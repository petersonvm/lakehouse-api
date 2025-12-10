import {
  AthenaClient,
  StartQueryExecutionCommand,
  GetQueryExecutionCommand,
  GetQueryResultsCommand,
  QueryExecutionState,
  StartQueryExecutionCommandInput,
  GetQueryResultsCommandInput,
  ResultSet,
  Row,
  Datum,
} from '@aws-sdk/client-athena';

import { config } from '../config';
import { AthenaQueryParams, AthenaQueryResult } from '../models';
import {
  AthenaQueryError,
  AthenaTimeoutError,
  AthenaThrottlingError,
  sleep,
  calculateBackoffDelay,
} from '../utils';

/**
 * AthenaService - Handles all interactions with AWS Athena
 * Provides robust query execution with exponential backoff polling
 */
export class AthenaService {
  private client: AthenaClient;
  private database: string;
  private outputLocation: string;
  private workgroup: string;

  constructor() {
    this.client = new AthenaClient({ region: config.athena.region });
    this.database = config.athena.database;
    this.outputLocation = `s3://${config.athena.outputBucket}/query-results/`;
    this.workgroup = config.athena.workgroup;
  }

  /**
   * Execute a query and return parsed results
   */
  async executeQuery<T extends Record<string, unknown>>(
    params: AthenaQueryParams
  ): Promise<AthenaQueryResult<T>> {
    const startTime = Date.now();

    // Step 1: Start query execution
    const queryExecutionId = await this.startQueryExecution(params);
    console.log(`Query started: ${queryExecutionId}`);

    try {
      // Step 2: Wait for query completion with exponential backoff
      await this.waitForQueryCompletion(queryExecutionId);

      // Step 3: Get and parse results
      const { data, nextToken } = await this.getQueryResults<T>(
        queryExecutionId,
        params.maxResults,
        params.nextToken
      );

      const executionTimeMs = Date.now() - startTime;
      console.log(`Query completed in ${executionTimeMs}ms, rows: ${data.length}`);

      return {
        data,
        nextToken,
        queryExecutionId,
        executionTimeMs,
      };
    } catch (error) {
      console.error(`Query failed: ${queryExecutionId}`, error);
      throw error;
    }
  }

  /**
   * Start a new query execution
   */
  private async startQueryExecution(params: AthenaQueryParams): Promise<string> {
    const input: StartQueryExecutionCommandInput = {
      QueryString: params.query,
      QueryExecutionContext: {
        Database: params.database || this.database,
      },
      ResultConfiguration: {
        OutputLocation: this.outputLocation,
      },
      WorkGroup: this.workgroup,
    };

    try {
      const command = new StartQueryExecutionCommand(input);
      const response = await this.client.send(command);

      if (!response.QueryExecutionId) {
        throw new AthenaQueryError('Failed to start query execution', 'No execution ID returned');
      }

      return response.QueryExecutionId;
    } catch (error) {
      if (this.isThrottlingError(error)) {
        throw new AthenaThrottlingError('StartQueryExecution rate limit exceeded');
      }
      throw new AthenaQueryError('Failed to start query', this.getErrorMessage(error));
    }
  }

  /**
   * Poll for query completion with exponential backoff
   */
  private async waitForQueryCompletion(queryExecutionId: string): Promise<void> {
    const { maxRetries, initialDelayMs, maxDelayMs } = config.query;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const state = await this.getQueryState(queryExecutionId);

      switch (state) {
        case QueryExecutionState.SUCCEEDED:
          return;

        case QueryExecutionState.FAILED:
          const errorMessage = await this.getQueryError(queryExecutionId);
          throw new AthenaQueryError('Query execution failed', errorMessage);

        case QueryExecutionState.CANCELLED:
          throw new AthenaQueryError('Query was cancelled');

        case QueryExecutionState.QUEUED:
        case QueryExecutionState.RUNNING:
          // Continue polling with exponential backoff
          const delay = calculateBackoffDelay(attempt, initialDelayMs, maxDelayMs);
          console.log(`Query ${queryExecutionId} state: ${state}, waiting ${delay}ms (attempt ${attempt + 1}/${maxRetries})`);
          await sleep(delay);
          break;

        default:
          throw new AthenaQueryError(`Unknown query state: ${state}`);
      }
    }

    throw new AthenaTimeoutError(queryExecutionId);
  }

  /**
   * Get current query execution state
   */
  private async getQueryState(queryExecutionId: string): Promise<QueryExecutionState | string> {
    try {
      const command = new GetQueryExecutionCommand({ QueryExecutionId: queryExecutionId });
      const response = await this.client.send(command);

      return response.QueryExecution?.Status?.State || 'UNKNOWN';
    } catch (error) {
      if (this.isThrottlingError(error)) {
        // On throttling, wait and retry the state check
        await sleep(1000);
        return this.getQueryState(queryExecutionId);
      }
      throw new AthenaQueryError('Failed to get query state', this.getErrorMessage(error));
    }
  }

  /**
   * Get error message from failed query
   */
  private async getQueryError(queryExecutionId: string): Promise<string> {
    try {
      const command = new GetQueryExecutionCommand({ QueryExecutionId: queryExecutionId });
      const response = await this.client.send(command);

      return response.QueryExecution?.Status?.StateChangeReason || 'Unknown error';
    } catch {
      return 'Unable to retrieve error details';
    }
  }

  /**
   * Get query results and parse them to typed objects
   */
  private async getQueryResults<T extends Record<string, unknown>>(
    queryExecutionId: string,
    maxResults?: number,
    nextToken?: string
  ): Promise<{ data: T[]; nextToken?: string }> {
    const input: GetQueryResultsCommandInput = {
      QueryExecutionId: queryExecutionId,
      MaxResults: maxResults || config.query.defaultLimit,
    };

    if (nextToken) {
      input.NextToken = nextToken;
    }

    try {
      const command = new GetQueryResultsCommand(input);
      const response = await this.client.send(command);

      const data = this.parseResultSet<T>(response.ResultSet);

      return {
        data,
        nextToken: response.NextToken,
      };
    } catch (error) {
      if (this.isThrottlingError(error)) {
        throw new AthenaThrottlingError('GetQueryResults rate limit exceeded');
      }
      throw new AthenaQueryError('Failed to get query results', this.getErrorMessage(error));
    }
  }

  /**
   * Parse Athena ResultSet to clean JSON objects
   * Athena returns data in a complex format with separate header and data rows
   */
  private parseResultSet<T extends Record<string, unknown>>(resultSet?: ResultSet): T[] {
    if (!resultSet?.Rows || resultSet.Rows.length === 0) {
      return [];
    }

    const rows = resultSet.Rows;
    const columnInfo = resultSet.ResultSetMetadata?.ColumnInfo || [];

    // First row contains column headers
    const headers = this.extractRowValues(rows[0]);

    // Skip header row and parse data rows
    const dataRows = rows.slice(1);

    return dataRows.map((row) => {
      const values = this.extractRowValues(row);
      const record: Record<string, unknown> = {};

      headers.forEach((header, index) => {
        const value = values[index];
        const columnType = columnInfo[index]?.Type?.toLowerCase() || 'varchar';

        // Convert value based on column type
        record[header] = this.convertValue(value, columnType);
      });

      return record as T;
    });
  }

  /**
   * Extract values from an Athena row
   */
  private extractRowValues(row: Row): string[] {
    return (row.Data || []).map((datum: Datum) => datum.VarCharValue || '');
  }

  /**
   * Convert string value to appropriate type based on column metadata
   */
  private convertValue(value: string, columnType: string): unknown {
    if (value === '' || value === null || value === undefined) {
      return null;
    }

    switch (columnType) {
      case 'integer':
      case 'int':
      case 'bigint':
      case 'smallint':
      case 'tinyint':
        const intVal = parseInt(value, 10);
        return isNaN(intVal) ? null : intVal;

      case 'double':
      case 'float':
      case 'real':
      case 'decimal':
        const floatVal = parseFloat(value);
        return isNaN(floatVal) ? null : floatVal;

      case 'boolean':
        return value.toLowerCase() === 'true';

      case 'array':
      case 'map':
      case 'struct':
        try {
          return JSON.parse(value);
        } catch {
          return value;
        }

      case 'timestamp':
      case 'date':
        return value; // Keep as ISO string

      default:
        return value;
    }
  }

  /**
   * Check if error is a throttling error
   */
  private isThrottlingError(error: unknown): boolean {
    if (error instanceof Error) {
      const errorName = (error as { name?: string }).name || '';
      const errorMessage = error.message || '';
      return (
        errorName === 'ThrottlingException' ||
        errorName === 'TooManyRequestsException' ||
        errorMessage.includes('Rate exceeded') ||
        errorMessage.includes('Throttling')
      );
    }
    return false;
  }

  /**
   * Extract error message from unknown error type
   */
  private getErrorMessage(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }
    return String(error);
  }
}

// Singleton instance
let athenaServiceInstance: AthenaService | null = null;

export function getAthenaService(): AthenaService {
  if (!athenaServiceInstance) {
    athenaServiceInstance = new AthenaService();
  }
  return athenaServiceInstance;
}
