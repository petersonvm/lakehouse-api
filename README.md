# POC API - Data Lakehouse RESTful Serverless API

RESTful Serverless API for exposing Data Lakehouse data (AWS Athena).

## 📋 Table of Contents

- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Project Structure](#project-structure)
- [Configuration](#configuration)
- [Build and Deploy](#build-and-deploy)
- [API Endpoints](#api-endpoints)
- [Error Handling](#error-handling)
- [Local Development](#local-development)

## 🏗️ Architecture

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐     ┌─────────────┐
│   Client    │────▶│ API Gateway  │────▶│   Lambda    │────▶│   Athena    │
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

### Components

- **API Gateway (HTTP API)**: Entry gateway for HTTP requests
- **Lambda Function**: Request processing and query orchestration
- **Athena**: SQL query engine over the Data Lake
- **S3**: Data storage (Parquet/Iceberg) and query results
- **Glue Catalog**: Table metadata

## ✅ Prerequisites

- Node.js 20.x
- npm or yarn
- AWS CLI configured
- Terraform >= 1.0.0
- AWS account with permissions to create resources

## 📁 Project Structure

```
Poc-API/
├── src/
│   ├── config/
│   │   └── index.ts           # Application configuration
│   ├── handlers/
│   │   ├── notebooks-health.handler.ts
│   │   ├── printers-alerts.handler.ts
│   │   ├── device-history.handler.ts
│   │   ├── telemetry-full.handler.ts
│   │   └── index.ts
│   ├── models/
│   │   └── index.ts           # TypeScript interfaces
│   ├── services/
│   │   ├── athena.service.ts  # Athena integration service
│   │   └── index.ts
│   ├── swagger/
│   │   ├── openapi.ts         # OpenAPI 3.0 specification
│   │   └── swagger-ui.ts      # Swagger UI handler
│   ├── utils/
│   │   ├── errors.ts          # Custom error classes
│   │   ├── helpers.ts         # Utility functions
│   │   └── index.ts
│   └── index.ts               # Entry point / Router
├── terraform/
│   ├── main.tf                # Main resources
│   ├── iam.tf                 # IAM roles and policies
│   ├── variables.tf           # Terraform variables
│   ├── outputs.tf             # Outputs
│   └── terraform.tfvars.example
├── package.json
├── tsconfig.json
└── README.md
```

## ⚙️ Configuration

### 1. Install dependencies

```bash
cd Poc-API
npm install
```

### 2. Configure Terraform variables

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars
```

Edit `terraform.tfvars` with your values:

```hcl
project_name     = "poc-api-athena"
environment      = "dev"
aws_region       = "us-east-1"
athena_database  = "medallion_poc"
data_lake_bucket = "your-datalake-bucket"  # REQUIRED
```

## 🚀 Build and Deploy

### Build TypeScript code

```bash
# Compile TypeScript to JavaScript
npm run build
```

### Create deployment package (ZIP)

**Linux/Mac:**
```bash
npm run package
```

**Windows (PowerShell):**
```bash
npm run package:win
```

This will:
1. Clean the `dist/` folder
2. Compile TypeScript
3. Create `function.zip` with compiled code

### Deploy Infrastructure

```bash
cd terraform

# Initialize Terraform
terraform init

# Preview changes
terraform plan

# Apply infrastructure
terraform apply
```

### Important Outputs

After deployment, you will see:

```
api_endpoint = "https://xxxxxxxxxx.execute-api.us-east-1.amazonaws.com"
endpoints = {
  notebooks_health = "https://xxx.../notebooks/health"
  printers_alerts  = "https://xxx.../printers/alerts"
  device_history   = "https://xxx.../devices/{deviceId}/history"
}
```

## 📡 API Endpoints

### GET /notebooks/health

Returns notebook health data from the Gold view.

**Query Parameters:**
| Parameter | Type   | Description                        | Example        |
|-----------|--------|------------------------------------| ---------------|
| status    | string | Filter by status                   | NON_COMPLIANT  |
| limit     | number | Record limit (max: 1000)           | 50             |
| nextToken | string | Pagination token                   | -              |

**Example:**
```bash
curl "https://api.../notebooks/health?status=NON_COMPLIANT&limit=10"
```

**Response:**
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

Returns printer alerts from the Gold view.

**Query Parameters:**
| Parameter | Type   | Description                        | Example   |
|-----------|--------|------------------------------------| ----------|
| level     | string | Filter by alert level              | CRITICAL  |
| limit     | number | Record limit (max: 1000)           | 50        |
| nextToken | string | Pagination token                   | -         |

**Example:**
```bash
curl "https://api.../printers/alerts?level=CRITICAL"
```

### GET /devices/{deviceId}/history

Returns metrics history for a specific device (Silver layer).

**Path Parameters:**
| Parameter | Type   | Description                   |
|-----------|--------|-------------------------------|
| deviceId  | string | Unique device identifier      |

**Query Parameters:**
| Parameter  | Type   | Description                                  | Default  |
|------------|--------|----------------------------------------------|----------|
| deviceType | string | Type: `notebook` or `printer`                | notebook |
| startDate  | string | Start date (ISO 8601)                        | -        |
| endDate    | string | End date (ISO 8601)                          | -        |
| limit      | number | Record limit                                 | 100      |
| nextToken  | string | Pagination token                             | -        |

**Example:**
```bash
curl "https://api.../devices/NB-001/history?deviceType=notebook&startDate=2025-01-01&limit=50"
```

## ⚠️ Error Handling

The API returns structured errors:

```json
{
  "success": false,
  "error": {
    "code": "ATHENA_TIMEOUT",
    "message": "Query execution timed out: abc-123"
  }
}
```

### Error Codes

| Code                | HTTP Status | Description                         |
|---------------------|-------------|-------------------------------------|
| VALIDATION_ERROR    | 400         | Invalid parameters                  |
| NOT_FOUND           | 404         | Resource not found                  |
| ATHENA_THROTTLING   | 429         | Athena rate limit exceeded          |
| ATHENA_TIMEOUT      | 504         | Query timeout                       |
| ATHENA_QUERY_ERROR  | 500         | Query execution error               |
| INTERNAL_ERROR      | 500         | Internal server error               |

## 🔧 Local Development

### Environment Variables

Create a `.env` file for local testing:

```env
ATHENA_DB=medallion_poc
OUTPUT_BUCKET=your-output-bucket
ATHENA_WORKGROUP=primary
AWS_REGION=us-east-1
QUERY_MAX_RETRIES=30
DEFAULT_LIMIT=100
MAX_LIMIT=1000
NODE_ENV=development
```

### Running Local Tests

For local testing, you can use tools such as:
- AWS SAM Local
- Localstack
- Jest with AWS SDK mocks

## 🔒 Security

- **Least Privilege**: Lambda role has only the required permissions
- **SQL Injection**: Parameters are sanitized before building queries
- **S3 Security**: Output bucket with encryption and public access blocked
- **CORS**: Configured in API Gateway

## 📊 Monitoring

- **CloudWatch Logs**: Lambda and API Gateway logs
- **Metrics**: Latency, errors, invocations
- **Query Execution ID**: Returned in each response for debugging

## 🧹 Cleanup

To remove all resources:

```bash
cd terraform
terraform destroy
```

**Warning**: This will remove all created resources, including the S3 output bucket.

## 📝 License

ISC
