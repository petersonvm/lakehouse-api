import { APIGatewayProxyResult } from 'aws-lambda';
import { SuccessResponse, ErrorResponse, ResponseMetadata } from '../models';
import { AppError } from './errors';

const DEFAULT_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

/**
 * Creates a successful API response
 */
export function successResponse<T>(
  data: T,
  metadata: Partial<ResponseMetadata> = {},
  statusCode: number = 200
): APIGatewayProxyResult {
  const response: SuccessResponse<T> = {
    success: true,
    data,
    metadata: {
      count: Array.isArray(data) ? data.length : 1,
      ...metadata,
    },
  };

  return {
    statusCode,
    headers: DEFAULT_HEADERS,
    body: JSON.stringify(response),
  };
}

/**
 * Creates an error API response
 */
export function errorResponse(
  error: Error | AppError,
  statusCode?: number
): APIGatewayProxyResult {
  const isAppError = error instanceof AppError;
  const code = isAppError ? error.code : 'INTERNAL_ERROR';
  const status = statusCode || (isAppError ? error.statusCode : 500);

  const response: ErrorResponse = {
    success: false,
    error: {
      code,
      message: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined,
    },
  };

  // Log error for debugging
  console.error('Error response:', {
    code,
    message: error.message,
    stack: error.stack,
  });

  return {
    statusCode: status,
    headers: DEFAULT_HEADERS,
    body: JSON.stringify(response),
  };
}

/**
 * Parse and validate limit parameter
 */
export function parseLimit(
  limitParam: string | undefined,
  defaultLimit: number,
  maxLimit: number
): number {
  if (!limitParam) return defaultLimit;

  const limit = parseInt(limitParam, 10);
  if (isNaN(limit) || limit < 1) return defaultLimit;
  return Math.min(limit, maxLimit);
}

/**
 * Sleep utility for exponential backoff
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Calculate delay with exponential backoff and jitter
 */
export function calculateBackoffDelay(
  attempt: number,
  initialDelay: number,
  maxDelay: number
): number {
  const exponentialDelay = initialDelay * Math.pow(2, attempt);
  const jitter = Math.random() * 0.3 * exponentialDelay; // Add up to 30% jitter
  return Math.min(exponentialDelay + jitter, maxDelay);
}

/**
 * Sanitize SQL identifier to prevent injection
 */
export function sanitizeIdentifier(value: string): string {
  // Only allow alphanumeric characters and underscores
  return value.replace(/[^a-zA-Z0-9_]/g, '');
}

/**
 * Escape SQL string value
 */
export function escapeSqlString(value: string): string {
  return value.replace(/'/g, "''");
}
