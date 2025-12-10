variable "project_name" {
  description = "Name of the project"
  type        = string
  default     = "poc-api-athena"
}

variable "environment" {
  description = "Environment name (dev, staging, prod)"
  type        = string
  default     = "dev"
}

variable "aws_region" {
  description = "AWS region for resources"
  type        = string
  default     = "us-east-1"
}

variable "athena_database" {
  description = "Name of the Athena database"
  type        = string
  default     = "medallion_poc"
}

variable "athena_workgroup" {
  description = "Name of the Athena workgroup"
  type        = string
  default     = "primary"
}

variable "data_lake_bucket" {
  description = "Name of the S3 bucket containing the Data Lake data (Parquet/Iceberg files)"
  type        = string
}

variable "lambda_timeout" {
  description = "Lambda function timeout in seconds"
  type        = number
  default     = 60
}

variable "lambda_memory" {
  description = "Lambda function memory in MB"
  type        = number
  default     = 256
}

variable "query_max_retries" {
  description = "Maximum retries for Athena query polling"
  type        = number
  default     = 30
}

variable "query_default_limit" {
  description = "Default limit for query results"
  type        = number
  default     = 100
}

variable "query_max_limit" {
  description = "Maximum limit for query results"
  type        = number
  default     = 1000
}

variable "tags" {
  description = "Tags to apply to all resources"
  type        = map(string)
  default     = {}
}

variable "lambda_zip_path" {
  description = "Path to the Lambda deployment package (ZIP file)"
  type        = string
  default     = "../function.zip"
}
