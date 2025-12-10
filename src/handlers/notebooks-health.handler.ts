import { APIGatewayProxyEvent, APIGatewayProxyResult, Context } from 'aws-lambda';
import { getAthenaService } from '../services';
import { config } from '../config';
import { NotebookHealth, NotebookHealthQueryParams } from '../models';
import {
  successResponse,
  errorResponse,
  parseLimit,
  escapeSqlString,
} from '../utils';

/**
 * GET /notebooks/health
 * 
 * Returns notebook health data from the gold layer view.
 * Supports filtering by status and pagination.
 * 
 * Query Parameters:
 *   - status: Filter by health status (e.g., NON_COMPLIANT, COMPLIANT)
 *   - limit: Maximum number of records to return (default: 100, max: 1000)
 *   - nextToken: Pagination token for subsequent requests
 */
export async function handler(
  event: APIGatewayProxyEvent,
  _context: Context
): Promise<APIGatewayProxyResult> {
  console.log('GET /notebooks/health', JSON.stringify({
    queryStringParameters: event.queryStringParameters,
    requestId: _context.awsRequestId,
  }));

  try {
    const params: NotebookHealthQueryParams = event.queryStringParameters || {};
    
    // Parse and validate parameters
    const limit = parseLimit(
      params.limit,
      config.query.defaultLimit,
      config.query.maxLimit
    );

    // Build query with optional status filter
    let query = `SELECT * FROM ${config.tables.gold.notebookHealth}`;
    
    if (params.status) {
      const sanitizedStatus = escapeSqlString(params.status.toUpperCase());
      query += ` WHERE security_status = '${sanitizedStatus}'`;  // Use actual column name
    }
    
    query += ` LIMIT ${limit}`;

    console.log('Executing query:', query);

    // Execute query
    const athenaService = getAthenaService();
    const result = await athenaService.executeQuery<NotebookHealth>({
      query,
      maxResults: limit,
      nextToken: params.nextToken,
    });

    return successResponse(result.data, {
      count: result.data.length,
      nextToken: result.nextToken,
      queryExecutionId: result.queryExecutionId,
      executionTimeMs: result.executionTimeMs,
    });

  } catch (error) {
    console.error('Handler error:', error);
    return errorResponse(error instanceof Error ? error : new Error(String(error)));
  }
}
