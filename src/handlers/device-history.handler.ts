import { APIGatewayProxyEvent, APIGatewayProxyResult, Context } from 'aws-lambda';
import { getAthenaService } from '../services';
import { config } from '../config';
import { DeviceHistory, DeviceHistoryQueryParams } from '../models';
import {
  successResponse,
  errorResponse,
  parseLimit,
  escapeSqlString,
  sanitizeIdentifier,
  ValidationError,
  NotFoundError,
} from '../utils';

/**
 * GET /devices/{deviceId}/history
 * 
 * Returns historical metrics for a specific device from the silver layer tables.
 * Supports filtering by device type, date range, and pagination.
 * 
 * Path Parameters:
 *   - deviceId: The unique identifier of the device
 * 
 * Query Parameters:
 *   - deviceType: Type of device ('notebook' or 'printer') - defaults to notebook
 *   - startDate: Start date for historical data (ISO format)
 *   - endDate: End date for historical data (ISO format)
 *   - limit: Maximum number of records to return (default: 100, max: 1000)
 *   - nextToken: Pagination token for subsequent requests
 */
export async function handler(
  event: APIGatewayProxyEvent,
  _context: Context
): Promise<APIGatewayProxyResult> {
  console.log('GET /devices/{deviceId}/history', JSON.stringify({
    pathParameters: event.pathParameters,
    queryStringParameters: event.queryStringParameters,
    requestId: _context.awsRequestId,
  }));

  try {
    // Extract and validate path parameters
    const deviceId = event.pathParameters?.deviceId;
    
    if (!deviceId) {
      throw new ValidationError('deviceId is required');
    }

    const sanitizedDeviceId = sanitizeIdentifier(deviceId);
    if (sanitizedDeviceId !== deviceId) {
      throw new ValidationError('Invalid deviceId format');
    }

    const params: DeviceHistoryQueryParams = event.queryStringParameters || {};
    
    // Parse and validate parameters
    const limit = parseLimit(
      params.limit,
      config.query.defaultLimit,
      config.query.maxLimit
    );

    const deviceType = params.deviceType || 'notebook';
    
    // Determine table based on device type
    let table: string;
    switch (deviceType) {
      case 'notebook':
        table = config.tables.silver.notebookMetrics;
        break;
      case 'printer':
        table = config.tables.silver.printers;
        break;
      default:
        throw new ValidationError(`Invalid deviceType: ${deviceType}. Must be 'notebook' or 'printer'`);
    }

    // Build query
    let query = `SELECT * FROM ${table} WHERE device_id = '${escapeSqlString(deviceId)}'`;
    
    // Add optional date filters (using event_timestamp column)
    if (params.startDate) {
      const sanitizedStartDate = escapeSqlString(params.startDate);
      query += ` AND event_timestamp >= TIMESTAMP '${sanitizedStartDate}'`;
    }
    
    if (params.endDate) {
      const sanitizedEndDate = escapeSqlString(params.endDate);
      query += ` AND event_timestamp <= TIMESTAMP '${sanitizedEndDate}'`;
    }
    
    // Order by event_timestamp descending (most recent first)
    query += ` ORDER BY event_timestamp DESC LIMIT ${limit}`;

    console.log('Executing query:', query);

    // Execute query
    const athenaService = getAthenaService();
    const result = await athenaService.executeQuery<DeviceHistory>({
      query,
      maxResults: limit,
      nextToken: params.nextToken,
    });

    // Check if device exists
    if (result.data.length === 0 && !params.nextToken) {
      throw new NotFoundError(`Device ${deviceId}`);
    }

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
