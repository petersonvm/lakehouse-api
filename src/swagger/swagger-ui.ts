import { APIGatewayProxyResult } from 'aws-lambda';
import { openApiSpec } from './openapi';

/**
 * Generate Swagger UI HTML page
 */
export function getSwaggerUIHtml(specUrl: string = '/openapi.json'): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>POC API - Data Lakehouse - Swagger UI</title>
  <link rel="stylesheet" type="text/css" href="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui.css">
  <link rel="icon" type="image/png" href="https://unpkg.com/swagger-ui-dist@5.9.0/favicon-32x32.png" sizes="32x32">
  <style>
    html { box-sizing: border-box; overflow-y: scroll; }
    *, *:before, *:after { box-sizing: inherit; }
    body { margin: 0; background: #fafafa; }
    .swagger-ui .topbar { display: none; }
    .swagger-ui .info { margin: 20px 0; }
    .swagger-ui .info .title { font-size: 2em; }
    .swagger-ui .info .description { font-size: 14px; line-height: 1.6; }
    .swagger-ui .info .description p { margin: 10px 0; }
    .swagger-ui .scheme-container { background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,0.1); }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui-bundle.js"></script>
  <script src="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui-standalone-preset.js"></script>
  <script>
    window.onload = function() {
      window.ui = SwaggerUIBundle({
        url: "${specUrl}",
        dom_id: '#swagger-ui',
        deepLinking: true,
        presets: [
          SwaggerUIBundle.presets.apis,
          SwaggerUIStandalonePreset
        ],
        plugins: [
          SwaggerUIBundle.plugins.DownloadUrl
        ],
        layout: "StandaloneLayout",
        defaultModelsExpandDepth: 1,
        defaultModelExpandDepth: 1,
        docExpansion: "list",
        filter: true,
        showExtensions: true,
        showCommonExtensions: true,
        tryItOutEnabled: true
      });
    };
  </script>
</body>
</html>`;
}

/**
 * Handler for /docs endpoint - returns Swagger UI
 */
export function handleSwaggerUI(apiEndpoint?: string): APIGatewayProxyResult {
  const specUrl = apiEndpoint ? `${apiEndpoint}/openapi.json` : '/openapi.json';
  
  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'text/html',
      'Access-Control-Allow-Origin': '*',
    },
    body: getSwaggerUIHtml(specUrl),
  };
}

/**
 * Handler for /openapi.json endpoint - returns OpenAPI spec
 */
export function handleOpenApiSpec(apiEndpoint?: string): APIGatewayProxyResult {
  // Update server URL if provided
  const spec = { ...openApiSpec };
  if (apiEndpoint) {
    spec.servers = [
      {
        url: apiEndpoint,
        description: 'Production API',
      },
    ];
  }

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
    body: JSON.stringify(spec, null, 2),
  };
}
