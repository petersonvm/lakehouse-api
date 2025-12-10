# POC API - Data Lakehouse RESTful Serverless API

API RESTful Serverless para exposição de dados do Data Lakehouse (AWS Athena).

## 📋 Sumário

- [Arquitetura](#arquitetura)
- [Pré-requisitos](#pré-requisitos)
- [Estrutura do Projeto](#estrutura-do-projeto)
- [Configuração](#configuração)
- [Build e Deploy](#build-e-deploy)
- [Endpoints da API](#endpoints-da-api)
- [Tratamento de Erros](#tratamento-de-erros)
- [Desenvolvimento Local](#desenvolvimento-local)

## 🏗️ Arquitetura

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐     ┌─────────────┐
│   Cliente   │────▶│ API Gateway  │────▶│   Lambda    │────▶│   Athena    │
│   (HTTP)    │◀────│  (HTTP API)  │◀────│  (Node.js)  │◀────│   Query     │
└─────────────┘     └──────────────┘     └─────────────┘     └──────┬──────┘
                                                                    │
                                                                    ▼
                                          ┌─────────────────────────────────────┐
                                          │         Data Lakehouse (S3)         │
                                          │  ┌─────────┐    ┌─────────────────┐ │
                                          │  │ Silver  │    │      Gold       │ │
                                          │  │ Tables  │    │     Views       │ │
                                          │  └─────────┘    └─────────────────┘ │
                                          └─────────────────────────────────────┘
```

### Componentes

- **API Gateway (HTTP API)**: Gateway de entrada para requisições HTTP
- **Lambda Function**: Processamento das requisições e orquestração de queries
- **Athena**: Motor de consultas SQL sobre o Data Lake
- **S3**: Armazenamento de dados (Parquet/Iceberg) e resultados de queries
- **Glue Catalog**: Metadados das tabelas

## ✅ Pré-requisitos

- Node.js 20.x
- npm ou yarn
- AWS CLI configurado
- Terraform >= 1.0.0
- Conta AWS com permissões para criar recursos

## 📁 Estrutura do Projeto

```
Poc-API/
├── src/
│   ├── config/
│   │   └── index.ts           # Configurações da aplicação
│   ├── handlers/
│   │   ├── notebooks-health.handler.ts
│   │   ├── printers-alerts.handler.ts
│   │   ├── device-history.handler.ts
│   │   └── index.ts
│   ├── models/
│   │   └── index.ts           # Interfaces TypeScript
│   ├── services/
│   │   ├── athena.service.ts  # Serviço de integração com Athena
│   │   └── index.ts
│   ├── utils/
│   │   ├── errors.ts          # Classes de erro customizadas
│   │   ├── helpers.ts         # Funções utilitárias
│   │   └── index.ts
│   └── index.ts               # Entry point / Router
├── terraform/
│   ├── main.tf                # Recursos principais
│   ├── iam.tf                 # Roles e policies IAM
│   ├── variables.tf           # Variáveis do Terraform
│   ├── outputs.tf             # Outputs
│   └── terraform.tfvars.example
├── package.json
├── tsconfig.json
└── README.md
```

## ⚙️ Configuração

### 1. Instalar dependências

```bash
cd Poc-API
npm install
```

### 2. Configurar variáveis do Terraform

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars
```

Edite `terraform.tfvars` com seus valores:

```hcl
project_name     = "poc-api-athena"
environment      = "dev"
aws_region       = "us-east-1"
athena_database  = "medallion_poc"
data_lake_bucket = "seu-bucket-datalake"  # OBRIGATÓRIO
```

## 🚀 Build e Deploy

### Build do código TypeScript

```bash
# Compilar TypeScript para JavaScript
npm run build
```

### Criar pacote de deploy (ZIP)

**Linux/Mac:**
```bash
npm run package
```

**Windows (PowerShell):**
```bash
npm run package:win
```

Isso irá:
1. Limpar a pasta `dist/`
2. Compilar TypeScript
3. Criar `function.zip` com o código compilado

### Deploy da Infraestrutura

```bash
cd terraform

# Inicializar Terraform
terraform init

# Visualizar mudanças
terraform plan

# Aplicar infraestrutura
terraform apply
```

### Outputs importantes

Após o deploy, você verá:

```
api_endpoint = "https://xxxxxxxxxx.execute-api.us-east-1.amazonaws.com"
endpoints = {
  notebooks_health = "https://xxx.../notebooks/health"
  printers_alerts  = "https://xxx.../printers/alerts"
  device_history   = "https://xxx.../devices/{deviceId}/history"
}
```

## 📡 Endpoints da API

### GET /notebooks/health

Retorna dados de saúde dos notebooks da view Gold.

**Query Parameters:**
| Parâmetro | Tipo   | Descrição                          | Exemplo        |
|-----------|--------|------------------------------------| ---------------|
| status    | string | Filtrar por status                 | NON_COMPLIANT  |
| limit     | number | Limite de registros (max: 1000)    | 50             |
| nextToken | string | Token para paginação               | -              |

**Exemplo:**
```bash
curl "https://api.../notebooks/health?status=NON_COMPLIANT&limit=10"
```

**Resposta:**
```json
{
  "success": true,
  "data": [
    {
      "device_id": "NB-001",
      "device_name": "Notebook HP Elite",
      "status": "NON_COMPLIANT",
      "compliance_score": 45,
      "last_check_date": "2025-01-15T10:30:00Z"
    }
  ],
  "metadata": {
    "count": 1,
    "nextToken": "eyJ...",
    "queryExecutionId": "abc-123",
    "executionTimeMs": 2340
  }
}
```

### GET /printers/alerts

Retorna alertas de impressoras da view Gold.

**Query Parameters:**
| Parâmetro | Tipo   | Descrição                          | Exemplo   |
|-----------|--------|------------------------------------| ----------|
| level     | string | Filtrar por nível de alerta        | CRITICAL  |
| limit     | number | Limite de registros (max: 1000)    | 50        |
| nextToken | string | Token para paginação               | -         |

**Exemplo:**
```bash
curl "https://api.../printers/alerts?level=CRITICAL"
```

### GET /devices/{deviceId}/history

Retorna histórico de métricas de um dispositivo específico (camada Silver).

**Path Parameters:**
| Parâmetro | Tipo   | Descrição                     |
|-----------|--------|-------------------------------|
| deviceId  | string | ID único do dispositivo       |

**Query Parameters:**
| Parâmetro  | Tipo   | Descrição                                    | Default  |
|------------|--------|----------------------------------------------|----------|
| deviceType | string | Tipo: `notebook` ou `printer`                | notebook |
| startDate  | string | Data inicial (ISO 8601)                      | -        |
| endDate    | string | Data final (ISO 8601)                        | -        |
| limit      | number | Limite de registros                          | 100      |
| nextToken  | string | Token para paginação                         | -        |

**Exemplo:**
```bash
curl "https://api.../devices/NB-001/history?deviceType=notebook&startDate=2025-01-01&limit=50"
```

## ⚠️ Tratamento de Erros

A API retorna erros estruturados:

```json
{
  "success": false,
  "error": {
    "code": "ATHENA_TIMEOUT",
    "message": "Query execution timed out: abc-123"
  }
}
```

### Códigos de Erro

| Código              | HTTP Status | Descrição                           |
|---------------------|-------------|-------------------------------------|
| VALIDATION_ERROR    | 400         | Parâmetros inválidos                |
| NOT_FOUND           | 404         | Recurso não encontrado              |
| ATHENA_THROTTLING   | 429         | Rate limit do Athena excedido       |
| ATHENA_TIMEOUT      | 504         | Query timeout                       |
| ATHENA_QUERY_ERROR  | 500         | Erro na execução da query           |
| INTERNAL_ERROR      | 500         | Erro interno do servidor            |

## 🔧 Desenvolvimento Local

### Variáveis de Ambiente

Crie um arquivo `.env` para testes locais:

```env
ATHENA_DB=medallion_poc
OUTPUT_BUCKET=seu-bucket-output
ATHENA_WORKGROUP=primary
AWS_REGION=us-east-1
QUERY_MAX_RETRIES=30
DEFAULT_LIMIT=100
MAX_LIMIT=1000
NODE_ENV=development
```

### Executar testes locais

Para testar localmente, você pode usar ferramentas como:
- AWS SAM Local
- Localstack
- Jest com mocks do AWS SDK

## 🔒 Segurança

- **Least Privilege**: A role do Lambda tem apenas as permissões necessárias
- **SQL Injection**: Parâmetros são sanitizados antes de construir queries
- **S3 Security**: Bucket de output com encryption e acesso público bloqueado
- **CORS**: Configurado no API Gateway

## 📊 Monitoramento

- **CloudWatch Logs**: Logs do Lambda e API Gateway
- **Métricas**: Latência, erros, invocações
- **Query Execution ID**: Retornado em cada resposta para debugging

## 🧹 Cleanup

Para remover todos os recursos:

```bash
cd terraform
terraform destroy
```

**Atenção**: Isso removerá todos os recursos criados, incluindo o bucket S3 de output.

## 📝 Licença

ISC
