import { APIGatewayProxyEvent, APIGatewayProxyResult, Context, APIGatewayProxyEventV2 } from 'aws-lambda';
import { handler as notebooksHealthHandler } from './handlers/notebooks-health.handler';
import { handler as printersAlertsHandler } from './handlers/printers-alerts.handler';
import { handler as deviceHistoryHandler } from './handlers/device-history.handler';
import { handler as telemetryFullHandler } from './handlers/telemetry-full.handler';
import { handleSwaggerUI, handleOpenApiSpec } from './swagger';
import { errorResponse, NotFoundError, ValidationError } from './utils';

// Type for both v1 and v2 API Gateway events
type APIGatewayEvent = APIGatewayProxyEvent | APIGatewayProxyEventV2;

/**
 * Normalize API Gateway event to v1 format
 * HTTP API (v2) has a different structure than REST API (v1)
 */
function normalizeEvent(event: APIGatewayEvent): APIGatewayProxyEvent {
  // Check if this is a v2 event (HTTP API)
  if ('requestContext' in event && 'http' in (event as APIGatewayProxyEventV2).requestContext) {
    const v2Event = event as APIGatewayProxyEventV2;
    return {
      httpMethod: v2Event.requestContext.http.method,
      path: v2Event.rawPath || v2Event.requestContext.http.path,
      resource: v2Event.rawPath,
      pathParameters: v2Event.pathParameters || null,
      queryStringParameters: v2Event.queryStringParameters || null,
      headers: v2Event.headers || {},
      body: v2Event.body || null,
      isBase64Encoded: v2Event.isBase64Encoded || false,
      stageVariables: null,
      requestContext: {
        accountId: v2Event.requestContext.accountId,
        apiId: v2Event.requestContext.apiId,
        httpMethod: v2Event.requestContext.http.method,
        path: v2Event.rawPath,
        stage: v2Event.requestContext.stage,
        requestId: v2Event.requestContext.requestId,
        resourceId: '',
        resourcePath: v2Event.rawPath,
        identity: {
          sourceIp: v2Event.requestContext.http.sourceIp,
          userAgent: v2Event.requestContext.http.userAgent,
        } as APIGatewayProxyEvent['requestContext']['identity'],
        authorizer: null,
        protocol: v2Event.requestContext.http.protocol,
        requestTimeEpoch: v2Event.requestContext.timeEpoch,
      },
      multiValueHeaders: {},
      multiValueQueryStringParameters: null,
    } as APIGatewayProxyEvent;
  }
  return event as APIGatewayProxyEvent;
}

/**
 * Main router handler for API Gateway
 * Routes requests to appropriate handlers based on path and method
 */
export async function handler(
  event: APIGatewayEvent,
  context: Context
): Promise<APIGatewayProxyResult> {
  // Normalize event to v1 format
  const normalizedEvent = normalizeEvent(event);
  
  console.log('Request received:', JSON.stringify({
    httpMethod: normalizedEvent.httpMethod,
    path: normalizedEvent.path,
    resource: normalizedEvent.resource,
    pathParameters: normalizedEvent.pathParameters,
    queryStringParameters: normalizedEvent.queryStringParameters,
    requestId: context.awsRequestId,
  }));

  try {
    const path = normalizedEvent.path || normalizedEvent.resource || '';
    const method = normalizedEvent.httpMethod;

    // Only GET methods are supported
    if (method !== 'GET') {
      throw new ValidationError(`Method ${method} not allowed`);
    }

    // Route to appropriate handler
    // Documentation routes
    if (path.match(/^\/docs\/?$/)) {
      const apiEndpoint = `https://${normalizedEvent.requestContext.apiId}.execute-api.${process.env.AWS_REGION || 'us-east-1'}.amazonaws.com`;
      return handleSwaggerUI(apiEndpoint);
    }

    if (path.match(/^\/openapi\.json\/?$/)) {
      const apiEndpoint = `https://${normalizedEvent.requestContext.apiId}.execute-api.${process.env.AWS_REGION || 'us-east-1'}.amazonaws.com`;
      return handleOpenApiSpec(apiEndpoint);
    }

    // API routes
    if (path.match(/^\/notebooks\/health\/?$/)) {
      return await notebooksHealthHandler(normalizedEvent, context);
    }

    if (path.match(/^\/printers\/alerts\/?$/)) {
      return await printersAlertsHandler(normalizedEvent, context);
    }

    if (path.match(/^\/devices\/[^/]+\/history\/?$/)) {
      return await deviceHistoryHandler(normalizedEvent, context);
    }

    if (path.match(/^\/telemetry\/full\/?$/)) {
      return await telemetryFullHandler(normalizedEvent, context);
    }

    // No matching route found
    throw new NotFoundError(`Route ${method} ${path}`);

  } catch (error) {
    console.error('Router error:', error);
    return errorResponse(error instanceof Error ? error : new Error(String(error)));
  }
}

// Export individual handlers for direct invocation
export { handler as notebooksHealthHandler } from './handlers/notebooks-health.handler';
export { handler as printersAlertsHandler } from './handlers/printers-alerts.handler';
export { handler as deviceHistoryHandler } from './handlers/device-history.handler';
