// Environment configuration
export const config = {
  athena: {
    database: process.env.ATHENA_DB || 'medallion_poc',
    outputBucket: process.env.OUTPUT_BUCKET || '',
    workgroup: process.env.ATHENA_WORKGROUP || 'primary',
    region: process.env.AWS_REGION || 'us-east-1',
  },
  query: {
    maxRetries: parseInt(process.env.QUERY_MAX_RETRIES || '30', 10),
    initialDelayMs: parseInt(process.env.QUERY_INITIAL_DELAY_MS || '500', 10),
    maxDelayMs: parseInt(process.env.QUERY_MAX_DELAY_MS || '10000', 10),
    defaultLimit: parseInt(process.env.DEFAULT_LIMIT || '100', 10),
    maxLimit: parseInt(process.env.MAX_LIMIT || '1000', 10),
  },
  tables: {
    silver: {
      notebookMetrics: 'silver_notebook_metrics',
      notebookSpecs: 'silver_notebook_specs',
      printers: 'silver_printers',
    },
    gold: {
      notebookHealth: 'vw_gold_notebook_health',
      printerAlerts: 'vw_gold_printer_alerts',
    },
  },
} as const;
