terraform {
  required_version = ">= 1.0.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.0"
    }
  }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = local.common_tags
  }
}

# Local variables
locals {
  common_tags = merge(
    {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "terraform"
    },
    var.tags
  )

  function_name = "${var.project_name}-${var.environment}"
}

# -----------------------------------------------------------------------------
# S3 Bucket for Athena Query Results
# -----------------------------------------------------------------------------

resource "aws_s3_bucket" "athena_output" {
  bucket = "${var.project_name}-${var.environment}-athena-output-${data.aws_caller_identity.current.account_id}"

  tags = local.common_tags
}

resource "aws_s3_bucket_versioning" "athena_output" {
  bucket = aws_s3_bucket.athena_output.id

  versioning_configuration {
    status = "Disabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "athena_output" {
  bucket = aws_s3_bucket.athena_output.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "athena_output" {
  bucket = aws_s3_bucket.athena_output.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Lifecycle rule to clean up old query results
resource "aws_s3_bucket_lifecycle_configuration" "athena_output" {
  bucket = aws_s3_bucket.athena_output.id

  rule {
    id     = "cleanup-old-results"
    status = "Enabled"

    filter {
      prefix = "query-results/"
    }

    expiration {
      days = 7
    }

    noncurrent_version_expiration {
      noncurrent_days = 1
    }
  }
}

# -----------------------------------------------------------------------------
# Lambda Function
# -----------------------------------------------------------------------------

resource "aws_lambda_function" "api" {
  filename         = var.lambda_zip_path
  function_name    = local.function_name
  role             = aws_iam_role.lambda_role.arn
  handler          = "index.handler"
  runtime          = "nodejs20.x"
  timeout          = var.lambda_timeout
  memory_size      = var.lambda_memory
  source_code_hash = filebase64sha256(var.lambda_zip_path)

  environment {
    variables = {
      ATHENA_DB              = var.athena_database
      OUTPUT_BUCKET          = aws_s3_bucket.athena_output.id
      ATHENA_WORKGROUP       = var.athena_workgroup
      QUERY_MAX_RETRIES      = tostring(var.query_max_retries)
      DEFAULT_LIMIT          = tostring(var.query_default_limit)
      MAX_LIMIT              = tostring(var.query_max_limit)
      NODE_ENV               = var.environment
    }
  }

  tags = local.common_tags
}

# CloudWatch Log Group for Lambda
resource "aws_cloudwatch_log_group" "lambda" {
  name              = "/aws/lambda/${local.function_name}"
  retention_in_days = 14

  tags = local.common_tags
}

# -----------------------------------------------------------------------------
# API Gateway (HTTP API)
# -----------------------------------------------------------------------------

resource "aws_apigatewayv2_api" "api" {
  name          = "${var.project_name}-${var.environment}"
  protocol_type = "HTTP"
  description   = "HTTP API for Data Lakehouse queries"

  cors_configuration {
    allow_origins = ["*"]
    allow_methods = ["GET", "OPTIONS"]
    allow_headers = ["Content-Type", "Authorization"]
    max_age       = 300
  }

  tags = local.common_tags
}

# Lambda integration for API Gateway
resource "aws_apigatewayv2_integration" "lambda" {
  api_id                 = aws_apigatewayv2_api.api.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.api.invoke_arn
  integration_method     = "POST"
  payload_format_version = "2.0"
}

# Route: GET /notebooks/health
resource "aws_apigatewayv2_route" "notebooks_health" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "GET /notebooks/health"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

# Route: GET /printers/alerts
resource "aws_apigatewayv2_route" "printers_alerts" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "GET /printers/alerts"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

# Route: GET /devices/{deviceId}/history
resource "aws_apigatewayv2_route" "device_history" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "GET /devices/{deviceId}/history"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

# Route: GET /docs (Swagger UI)
resource "aws_apigatewayv2_route" "swagger_docs" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "GET /docs"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

# Route: GET /openapi.json (OpenAPI Spec)
resource "aws_apigatewayv2_route" "openapi_spec" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "GET /openapi.json"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

# Route: GET /telemetry/full (Full Telemetry Data)
resource "aws_apigatewayv2_route" "telemetry_full" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "GET /telemetry/full"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

# Default stage with auto-deploy
resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.api.id
  name        = "$default"
  auto_deploy = true

  access_log_settings {
    destination_arn = aws_cloudwatch_log_group.api_gateway.arn
    format = jsonencode({
      requestId         = "$context.requestId"
      ip                = "$context.identity.sourceIp"
      requestTime       = "$context.requestTime"
      httpMethod        = "$context.httpMethod"
      routeKey          = "$context.routeKey"
      status            = "$context.status"
      protocol          = "$context.protocol"
      responseLength    = "$context.responseLength"
      integrationError  = "$context.integrationErrorMessage"
      integrationLatency = "$context.integrationLatency"
    })
  }

  tags = local.common_tags
}

# CloudWatch Log Group for API Gateway
resource "aws_cloudwatch_log_group" "api_gateway" {
  name              = "/aws/apigateway/${var.project_name}-${var.environment}"
  retention_in_days = 14

  tags = local.common_tags
}

# Lambda permission for API Gateway
resource "aws_lambda_permission" "api_gateway" {
  statement_id  = "AllowExecutionFromAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.api.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.api.execution_arn}/*/*"
}
