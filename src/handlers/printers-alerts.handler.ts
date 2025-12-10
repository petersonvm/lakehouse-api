import { APIGatewayProxyEvent, APIGatewayProxyResult, Context } from 'aws-lambda';
import { getAthenaService } from '../services';
import { config } from '../config';
import { PrinterAlert, PrinterAlertsQueryParams } from '../models';
import {
  successResponse,
  errorResponse,
  parseLimit,
  escapeSqlString,
} from '../utils';

/**
 * GET /printers/alerts
 * 
 * Returns printer alerts from the gold layer view.
 * Supports filtering by alert level and pagination.
 * 
 * Query Parameters:
 *   - level: Filter by alert level (e.g., CRITICAL, WARNING, INFO)
 *   - limit: Maximum number of records to return (default: 100, max: 1000)
 *   - nextToken: Pagination token for subsequent requests
 */
export async function handler(
  event: APIGatewayProxyEvent,
  _context: Context
): Promise<APIGatewayProxyResult> {
  console.log('GET /printers/alerts', JSON.stringify({
    queryStringParameters: event.queryStringParameters,
    requestId: _context.awsRequestId,
  }));

  try {
    const params: PrinterAlertsQueryParams = event.queryStringParameters || {};
    
    // Parse and validate parameters
    const limit = parseLimit(
      params.limit,
      config.query.defaultLimit,
      config.query.maxLimit
    );

    // Build query with optional level filter
    let query = `SELECT * FROM ${config.tables.gold.printerAlerts}`;
    
    if (params.level) {
      const sanitizedLevel = escapeSqlString(params.level.toUpperCase());
      query += ` WHERE alert_level = '${sanitizedLevel}'`;
    }
    
    query += ` LIMIT ${limit}`;

    console.log('Executing query:', query);

    // Execute query
    const athenaService = getAthenaService();
    const result = await athenaService.executeQuery<PrinterAlert>({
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
