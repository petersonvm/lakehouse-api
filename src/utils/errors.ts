// Custom error classes for the application

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode: number = 500,
    code: string = 'INTERNAL_ERROR',
    isOperational: boolean = true
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = isOperational;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class AthenaQueryError extends AppError {
  constructor(message: string, details?: string) {
    super(
      message,
      500,
      'ATHENA_QUERY_ERROR'
    );
    if (details) {
      this.message = `${message}: ${details}`;
    }
  }
}

export class AthenaTimeoutError extends AppError {
  constructor(queryExecutionId: string) {
    super(
      `Query execution timed out: ${queryExecutionId}`,
      504,
      'ATHENA_TIMEOUT'
    );
  }
}

export class AthenaThrottlingError extends AppError {
  constructor(message: string = 'Rate limit exceeded') {
    super(message, 429, 'ATHENA_THROTTLING');
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 400, 'VALIDATION_ERROR');
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string) {
    super(`Resource not found: ${resource}`, 404, 'NOT_FOUND');
  }
}
