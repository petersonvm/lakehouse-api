# -----------------------------------------------------------------------------
# Outputs
# -----------------------------------------------------------------------------

output "api_endpoint" {
  description = "Base URL for the API Gateway"
  value       = aws_apigatewayv2_api.api.api_endpoint
}

output "api_id" {
  description = "API Gateway ID"
  value       = aws_apigatewayv2_api.api.id
}

output "lambda_function_name" {
  description = "Name of the Lambda function"
  value       = aws_lambda_function.api.function_name
}

output "lambda_function_arn" {
  description = "ARN of the Lambda function"
  value       = aws_lambda_function.api.arn
}

output "lambda_role_arn" {
  description = "ARN of the Lambda IAM role"
  value       = aws_iam_role.lambda_role.arn
}

output "athena_output_bucket" {
  description = "S3 bucket for Athena query results"
  value       = aws_s3_bucket.athena_output.id
}

output "athena_output_bucket_arn" {
  description = "ARN of the S3 bucket for Athena query results"
  value       = aws_s3_bucket.athena_output.arn
}

output "cloudwatch_log_group_lambda" {
  description = "CloudWatch Log Group for Lambda"
  value       = aws_cloudwatch_log_group.lambda.name
}

output "cloudwatch_log_group_api" {
  description = "CloudWatch Log Group for API Gateway"
  value       = aws_cloudwatch_log_group.api_gateway.name
}

# Formatted API endpoints
output "endpoints" {
  description = "Available API endpoints"
  value = {
    notebooks_health = "${aws_apigatewayv2_api.api.api_endpoint}/notebooks/health"
    printers_alerts  = "${aws_apigatewayv2_api.api.api_endpoint}/printers/alerts"
    device_history   = "${aws_apigatewayv2_api.api.api_endpoint}/devices/{deviceId}/history"
    swagger_docs     = "${aws_apigatewayv2_api.api.api_endpoint}/docs"
    openapi_spec     = "${aws_apigatewayv2_api.api.api_endpoint}/openapi.json"
  }
}
