// API Response interfaces
export interface ApiResponse {
  statusCode: number;
  body: string;
  headers: Record<string, string>;
}

export interface SuccessResponse<T> {
  success: true;
  data: T;
  metadata: ResponseMetadata;
}

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: string;
  };
}

export interface ResponseMetadata {
  count: number;
  nextToken?: string;
  queryExecutionId?: string;
  executionTimeMs?: number;
}

// Athena related interfaces
export interface AthenaQueryParams {
  query: string;
  database?: string;
  maxResults?: number;
  nextToken?: string;
}

export interface AthenaQueryResult<T> {
  data: T[];
  nextToken?: string;
  queryExecutionId: string;
  executionTimeMs: number;
}

// Query parameter interfaces
export interface NotebookHealthQueryParams {
  status?: string;
  limit?: string;
  nextToken?: string;
}

export interface PrinterAlertsQueryParams {
  level?: string;
  limit?: string;
  nextToken?: string;
}

export interface DeviceHistoryQueryParams {
  deviceType?: 'notebook' | 'printer';
  startDate?: string;
  endDate?: string;
  limit?: string;
  nextToken?: string;
}

// Data model interfaces
export interface NotebookHealth {
  device_id: string;
  device_name?: string;
  status: string;
  compliance_score?: number;
  last_check_date?: string;
  issues?: string[];
  [key: string]: unknown;
}

export interface PrinterAlert {
  device_id: string;
  device_name?: string;
  alert_level: string;
  alert_type?: string;
  message?: string;
  created_at?: string;
  [key: string]: unknown;
}

export interface DeviceHistory {
  device_id: string;
  timestamp: string;
  metric_name?: string;
  metric_value?: number | string;
  [key: string]: unknown;
}
