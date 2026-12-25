/** Reads a required environment variable. */
function required(name) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }

  return value;
}

/** Reads a positive integer environment variable. */
function positiveInteger(name, fallback) {
  const value = Number(process.env[name] ?? fallback);

  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`Invalid environment variable: ${name}`);
  }

  return value;
}

export const config = {
  aws: {
    region: required('AWS_REGION'),
    endpoint: required('SQS_ENDPOINT'),
    accessKeyId: required('AWS_ACCESS_KEY_ID'),
    secretAccessKey: required('AWS_SECRET_ACCESS_KEY'),
    queueName: required('SQS_QUEUE_NAME'),
  },

  redis: {
    host: required('REDIS_HOST'),
    port: positiveInteger('REDIS_PORT', 6379),
  },

  partner: {
    webhookUrl: required('PARTNER_WEBHOOK_URL'),
    webhookSecret: required('PARTNER_WEBHOOK_SECRET'),
    timeoutMs: positiveInteger('PARTNER_WEBHOOK_TIMEOUT_MS', 5000),
  },

  deduplicationTtl: positiveInteger('EVENT_DEDUP_TTL_SECONDS', 604800),
};
