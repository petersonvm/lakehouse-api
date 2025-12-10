import { config } from '../config';

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'POC API - Data Lakehouse',
    description: `
API RESTful Serverless para consulta de dados do Data Lakehouse (AWS Athena).

## Visão Geral
Esta API permite que sistemas externos consultem dados do Data Lakehouse de forma síncrona e paginada, 
sem precisarem escrever SQL diretamente.

## Camadas de Dados
- **Silver (Tabelas Físicas):** Dados detalhados e históricos
- **Gold (Views):** Dados agregados e otimizados para consumo

## Autenticação
Atualmente a API não requer autenticação. Em produção, considere adicionar API Keys ou IAM Auth.

## Paginação
Todas as respostas de lista suportam paginação via:
- \`limit\`: Número máximo de registros (default: 100, max: 1000)
- \`nextToken\`: Token para buscar próxima página

## Rate Limiting
A API utiliza AWS Athena que possui limites de concorrência. Em caso de throttling, aguarde e tente novamente.
    `,
    version: '1.0.0',
    contact: {
      name: 'HP WSAS Team',
      email: 'wsas-team@hp.com',
    },
    license: {
      name: 'ISC',
    },
  },
  servers: [
    {
      url: process.env.API_ENDPOINT || 'https://96nsg6jbhk.execute-api.us-east-1.amazonaws.com',
      description: 'Production API',
    },
  ],
  tags: [
    {
      name: 'Notebooks',
      description: 'Operações relacionadas a notebooks/workstations',
    },
    {
      name: 'Printers',
      description: 'Operações relacionadas a impressoras',
    },
    {
      name: 'Devices',
      description: 'Operações gerais de dispositivos',
    },
    {
      name: 'Telemetry',
      description: 'Dados de telemetria completos em formato aninhado',
    },
    {
      name: 'Documentation',
      description: 'Documentação da API',
    },
  ],
  paths: {
    '/notebooks/health': {
      get: {
        tags: ['Notebooks'],
        summary: 'Listar status de saúde dos notebooks',
        description: `
Retorna dados de saúde e compliance dos notebooks/workstations.

Consulta a view Gold \`${config.tables.gold.notebookHealth}\` que agrega informações de:
- Status de compliance (COMPLIANT/NON_COMPLIANT)
- Informações de hardware (RAM, CPU, modelo)
- Sistema operacional e versão
- Status de Secure Boot
        `,
        operationId: 'getNotebooksHealth',
        parameters: [
          {
            name: 'status',
            in: 'query',
            description: 'Filtrar por status de segurança',
            required: false,
            schema: {
              type: 'string',
              enum: ['COMPLIANT', 'NON_COMPLIANT'],
              example: 'NON_COMPLIANT',
            },
          },
          {
            name: 'limit',
            in: 'query',
            description: 'Número máximo de registros a retornar',
            required: false,
            schema: {
              type: 'integer',
              minimum: 1,
              maximum: 1000,
              default: 100,
              example: 50,
            },
          },
          {
            name: 'nextToken',
            in: 'query',
            description: 'Token de paginação para buscar próxima página',
            required: false,
            schema: {
              type: 'string',
            },
          },
        ],
        responses: {
          '200': {
            description: 'Lista de notebooks com status de saúde',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/NotebookHealthResponse',
                },
                example: {
                  success: true,
                  data: [
                    {
                      device_id: '3F189B0F1F537B46675EB92F1DAF37B949E7B72E60B9ED5C1FF528B571BFED1F',
                      event_timestamp: '2025-11-20T07:48:02.588819Z',
                      manufacturer: 'HP',
                      model: 'HP Z2 Tower G4 Workstation',
                      os_name: 'Microsoft Windows 10 Pro',
                      os_version: '10.0.22621',
                      cpu_model: 'Intel(R) Core(TM) i5-8500 CPU @ 3.00GHz',
                      ram_gb: 32,
                      secure_boot_status: 'AA==',
                      security_status: 'NON_COMPLIANT',
                    },
                  ],
                  metadata: {
                    count: 1,
                    nextToken: 'eyJ...',
                    queryExecutionId: '3947d38e-92e8-464e-864a-f8a37a30a03f',
                    executionTimeMs: 2528,
                  },
                },
              },
            },
          },
          '400': {
            $ref: '#/components/responses/BadRequest',
          },
          '500': {
            $ref: '#/components/responses/InternalError',
          },
          '504': {
            $ref: '#/components/responses/Timeout',
          },
        },
      },
    },
    '/printers/alerts': {
      get: {
        tags: ['Printers'],
        summary: 'Listar alertas de impressoras',
        description: `
Retorna alertas ativos de impressoras.

Consulta a view Gold \`${config.tables.gold.printerAlerts}\` que contém:
- Alertas de nível crítico, warning e info
- Informações do dispositivo
- Timestamp do alerta
        `,
        operationId: 'getPrinterAlerts',
        parameters: [
          {
            name: 'level',
            in: 'query',
            description: 'Filtrar por nível de alerta',
            required: false,
            schema: {
              type: 'string',
              enum: ['CRITICAL', 'WARNING', 'INFO'],
              example: 'CRITICAL',
            },
          },
          {
            name: 'limit',
            in: 'query',
            description: 'Número máximo de registros a retornar',
            required: false,
            schema: {
              type: 'integer',
              minimum: 1,
              maximum: 1000,
              default: 100,
            },
          },
          {
            name: 'nextToken',
            in: 'query',
            description: 'Token de paginação para buscar próxima página',
            required: false,
            schema: {
              type: 'string',
            },
          },
        ],
        responses: {
          '200': {
            description: 'Lista de alertas de impressoras',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/PrinterAlertsResponse',
                },
                example: {
                  success: true,
                  data: [],
                  metadata: {
                    count: 0,
                    queryExecutionId: '3f71d295-c67e-4fc0-afa4-33979c78659a',
                    executionTimeMs: 1797,
                  },
                },
              },
            },
          },
          '400': {
            $ref: '#/components/responses/BadRequest',
          },
          '500': {
            $ref: '#/components/responses/InternalError',
          },
        },
      },
    },
    '/devices/{deviceId}/history': {
      get: {
        tags: ['Devices'],
        summary: 'Obter histórico de métricas de um dispositivo',
        description: `
Retorna o histórico temporal de métricas de um dispositivo específico.

Consulta as tabelas Silver:
- \`${config.tables.silver.notebookMetrics}\` para notebooks
- \`${config.tables.silver.printers}\` para impressoras

Use o parâmetro \`deviceType\` para especificar qual tabela consultar.
        `,
        operationId: 'getDeviceHistory',
        parameters: [
          {
            name: 'deviceId',
            in: 'path',
            description: 'ID único do dispositivo (hash SHA256)',
            required: true,
            schema: {
              type: 'string',
              pattern: '^[A-Fa-f0-9]{64}$',
              example: '3F189B0F1F537B46675EB92F1DAF37B949E7B72E60B9ED5C1FF528B571BFED1F',
            },
          },
          {
            name: 'deviceType',
            in: 'query',
            description: 'Tipo do dispositivo',
            required: false,
            schema: {
              type: 'string',
              enum: ['notebook', 'printer'],
              default: 'notebook',
            },
          },
          {
            name: 'startDate',
            in: 'query',
            description: 'Data inicial do histórico (ISO 8601)',
            required: false,
            schema: {
              type: 'string',
              format: 'date-time',
              example: '2025-01-01T00:00:00Z',
            },
          },
          {
            name: 'endDate',
            in: 'query',
            description: 'Data final do histórico (ISO 8601)',
            required: false,
            schema: {
              type: 'string',
              format: 'date-time',
              example: '2025-12-31T23:59:59Z',
            },
          },
          {
            name: 'limit',
            in: 'query',
            description: 'Número máximo de registros a retornar',
            required: false,
            schema: {
              type: 'integer',
              minimum: 1,
              maximum: 1000,
              default: 100,
            },
          },
          {
            name: 'nextToken',
            in: 'query',
            description: 'Token de paginação',
            required: false,
            schema: {
              type: 'string',
            },
          },
        ],
        responses: {
          '200': {
            description: 'Histórico de métricas do dispositivo',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/DeviceHistoryResponse',
                },
              },
            },
          },
          '400': {
            $ref: '#/components/responses/BadRequest',
          },
          '404': {
            $ref: '#/components/responses/NotFound',
          },
          '500': {
            $ref: '#/components/responses/InternalError',
          },
        },
      },
    },
    '/docs': {
      get: {
        tags: ['Documentation'],
        summary: 'Swagger UI',
        description: 'Interface visual da documentação da API',
        operationId: 'getSwaggerUI',
        responses: {
          '200': {
            description: 'Página HTML do Swagger UI',
            content: {
              'text/html': {
                schema: {
                  type: 'string',
                },
              },
            },
          },
        },
      },
    },
    '/openapi.json': {
      get: {
        tags: ['Documentation'],
        summary: 'OpenAPI Specification',
        description: 'Especificação OpenAPI 3.0 em formato JSON',
        operationId: 'getOpenApiSpec',
        responses: {
          '200': {
            description: 'OpenAPI specification',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                },
              },
            },
          },
        },
      },
    },
    '/telemetry/full': {
      get: {
        tags: ['Telemetry'],
        summary: 'Telemetria completa dos dispositivos',
        description: 'Retorna dados de telemetria completos em formato aninhado (nested JSON) incluindo informações de hardware, BIOS, OS, CPU, UEFI, Storage e TPM',
        operationId: 'getTelemetryFull',
        parameters: [
          {
            name: 'deviceId',
            in: 'query',
            description: 'Filtrar por ID do dispositivo',
            required: false,
            schema: {
              type: 'string',
            },
          },
          {
            name: 'orgId',
            in: 'query',
            description: 'Filtrar por ID da organização',
            required: false,
            schema: {
              type: 'string',
            },
          },
          {
            name: 'limit',
            in: 'query',
            description: 'Número máximo de registros a retornar',
            required: false,
            schema: {
              type: 'integer',
              minimum: 1,
              maximum: 100,
              default: 10,
            },
          },
        ],
        responses: {
          '200': {
            description: 'Lista de dispositivos com telemetria completa',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/TelemetryFullResponse',
                },
              },
            },
          },
          '400': {
            $ref: '#/components/responses/BadRequest',
          },
          '500': {
            $ref: '#/components/responses/InternalError',
          },
        },
      },
    },
  },
  components: {
    schemas: {
      NotebookHealth: {
        type: 'object',
        properties: {
          device_id: {
            type: 'string',
            description: 'ID único do dispositivo (hash SHA256)',
          },
          event_timestamp: {
            type: 'string',
            format: 'date-time',
            description: 'Timestamp do evento',
          },
          manufacturer: {
            type: 'string',
            description: 'Fabricante do dispositivo',
          },
          model: {
            type: 'string',
            description: 'Modelo do dispositivo',
          },
          os_name: {
            type: 'string',
            description: 'Nome do sistema operacional',
          },
          os_version: {
            type: 'string',
            description: 'Versão do sistema operacional',
          },
          cpu_model: {
            type: 'string',
            description: 'Modelo do processador',
          },
          ram_gb: {
            type: 'integer',
            description: 'Quantidade de RAM em GB',
          },
          ram_bytes_total: {
            type: 'integer',
            format: 'int64',
            description: 'Quantidade de RAM em bytes',
          },
          secure_boot_status: {
            type: 'string',
            description: 'Status do Secure Boot (Base64)',
          },
          security_status: {
            type: 'string',
            enum: ['COMPLIANT', 'NON_COMPLIANT'],
            description: 'Status de compliance de segurança',
          },
        },
      },
      PrinterAlert: {
        type: 'object',
        properties: {
          device_id: {
            type: 'string',
            description: 'ID único do dispositivo',
          },
          device_name: {
            type: 'string',
            description: 'Nome do dispositivo',
          },
          alert_level: {
            type: 'string',
            enum: ['CRITICAL', 'WARNING', 'INFO'],
            description: 'Nível do alerta',
          },
          alert_type: {
            type: 'string',
            description: 'Tipo do alerta',
          },
          message: {
            type: 'string',
            description: 'Mensagem do alerta',
          },
          created_at: {
            type: 'string',
            format: 'date-time',
            description: 'Data de criação do alerta',
          },
        },
      },
      DeviceHistory: {
        type: 'object',
        properties: {
          device_id: {
            type: 'string',
            description: 'ID único do dispositivo',
          },
          event_timestamp: {
            type: 'string',
            format: 'date-time',
            description: 'Timestamp do registro',
          },
          ram_bytes_total: {
            type: 'integer',
            format: 'int64',
            description: 'RAM total em bytes',
          },
        },
        additionalProperties: true,
      },
      ResponseMetadata: {
        type: 'object',
        properties: {
          count: {
            type: 'integer',
            description: 'Número de registros retornados',
          },
          nextToken: {
            type: 'string',
            description: 'Token para buscar próxima página',
          },
          queryExecutionId: {
            type: 'string',
            description: 'ID de execução da query no Athena',
          },
          executionTimeMs: {
            type: 'integer',
            description: 'Tempo de execução em milissegundos',
          },
        },
      },
      NotebookHealthResponse: {
        type: 'object',
        properties: {
          success: {
            type: 'boolean',
            example: true,
          },
          data: {
            type: 'array',
            items: {
              $ref: '#/components/schemas/NotebookHealth',
            },
          },
          metadata: {
            $ref: '#/components/schemas/ResponseMetadata',
          },
        },
      },
      PrinterAlertsResponse: {
        type: 'object',
        properties: {
          success: {
            type: 'boolean',
            example: true,
          },
          data: {
            type: 'array',
            items: {
              $ref: '#/components/schemas/PrinterAlert',
            },
          },
          metadata: {
            $ref: '#/components/schemas/ResponseMetadata',
          },
        },
      },
      DeviceHistoryResponse: {
        type: 'object',
        properties: {
          success: {
            type: 'boolean',
            example: true,
          },
          data: {
            type: 'array',
            items: {
              $ref: '#/components/schemas/DeviceHistory',
            },
          },
          metadata: {
            $ref: '#/components/schemas/ResponseMetadata',
          },
        },
      },
      TelemetryDevice: {
        type: 'object',
        properties: {
          _id: {
            type: 'string',
            description: 'ID único do registro de telemetria',
          },
          anonymizedDeviceId: {
            type: 'string',
            description: 'ID anonimizado do dispositivo (SHA256)',
          },
          orgId: {
            type: 'string',
            description: 'ID da organização',
          },
          payload: {
            type: 'object',
            properties: {
              programRuntimeInfo: {
                type: 'object',
                properties: {
                  version: { type: 'string' },
                  lastRunTimestamp: { type: 'string' },
                },
              },
              computerInfo: {
                type: 'object',
                properties: {
                  manufacturer: { type: 'string' },
                  model: { type: 'string' },
                },
              },
              biosInfo: {
                type: 'object',
                properties: {
                  vendor: { type: 'string' },
                  version: { type: 'string' },
                  releaseDate: { type: 'string' },
                  revision: { type: 'string' },
                },
              },
              osInfo: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  version: { type: 'string' },
                  architecture: { type: 'string' },
                  kernelVersion: { type: 'string' },
                  language: { type: 'string' },
                },
              },
              cpuInfo: {
                type: 'object',
                properties: {
                  vendor: { type: 'string' },
                  name: { type: 'string' },
                  coreCount: { type: 'integer' },
                  logicalProcessorCount: { type: 'integer' },
                  maxClockSpeed: { type: 'integer' },
                },
              },
              uefiVariablesInfo: {
                type: 'object',
                properties: {
                  secureBootEnabled: { type: 'boolean' },
                  uefiVariables: { 
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        name: { type: 'string' },
                        guid: { type: 'string' },
                        attributes: { type: 'integer' },
                        size: { type: 'integer' },
                      },
                    },
                  },
                },
              },
              storageInfo: {
                type: 'object',
                properties: {
                  disks: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        model: { type: 'string' },
                        size: { type: 'string' },
                        type: { type: 'string' },
                        serialNumber: { type: 'string' },
                      },
                    },
                  },
                },
              },
              tpmInfo: {
                type: 'object',
                properties: {
                  present: { type: 'boolean' },
                  manufacturerId: { type: 'string' },
                  manufacturerVersion: { type: 'string' },
                  specVersion: { type: 'string' },
                },
              },
            },
          },
        },
      },
      TelemetryFullResponse: {
        type: 'object',
        properties: {
          success: {
            type: 'boolean',
            example: true,
          },
          data: {
            type: 'array',
            items: {
              $ref: '#/components/schemas/TelemetryDevice',
            },
          },
          metadata: {
            $ref: '#/components/schemas/ResponseMetadata',
          },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          success: {
            type: 'boolean',
            example: false,
          },
          error: {
            type: 'object',
            properties: {
              code: {
                type: 'string',
                description: 'Código do erro',
              },
              message: {
                type: 'string',
                description: 'Mensagem descritiva do erro',
              },
              details: {
                type: 'string',
                description: 'Detalhes adicionais (apenas em desenvolvimento)',
              },
            },
          },
        },
      },
    },
    responses: {
      BadRequest: {
        description: 'Requisição inválida',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/ErrorResponse',
            },
            example: {
              success: false,
              error: {
                code: 'VALIDATION_ERROR',
                message: 'Invalid parameter: limit must be a positive integer',
              },
            },
          },
        },
      },
      NotFound: {
        description: 'Recurso não encontrado',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/ErrorResponse',
            },
            example: {
              success: false,
              error: {
                code: 'NOT_FOUND',
                message: 'Resource not found: Device ABC123',
              },
            },
          },
        },
      },
      InternalError: {
        description: 'Erro interno do servidor',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/ErrorResponse',
            },
            example: {
              success: false,
              error: {
                code: 'ATHENA_QUERY_ERROR',
                message: 'Query execution failed: table not found',
              },
            },
          },
        },
      },
      Timeout: {
        description: 'Timeout na execução da query',
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/ErrorResponse',
            },
            example: {
              success: false,
              error: {
                code: 'ATHENA_TIMEOUT',
                message: 'Query execution timed out: abc-123-def',
              },
            },
          },
        },
      },
    },
  },
};
