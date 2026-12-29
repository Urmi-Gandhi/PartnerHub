import Joi from 'joi';

/** Validates required application and database environment variables. */
export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),

  PORT: Joi.number().port().min(1).default(3000),

  DB_HOST: Joi.string().required(),

  DB_PORT: Joi.number().port().min(1).required(),

  DB_USERNAME: Joi.string().required(),

  DB_PASSWORD: Joi.string().required(),

  DB_DATABASE: Joi.string().required(),

  JWT_SECRET: Joi.string().min(32).required(),

  JWT_EXPIRES_IN_SECONDS: Joi.number().integer().positive().default(3600),

  REDIS_HOST: Joi.string().default('127.0.0.1'),

  REDIS_PORT: Joi.number().port().min(1).default(6379),

  PARTNER_RATE_LIMIT_MAX: Joi.number().integer().positive().default(100),

  PARTNER_RATE_LIMIT_WINDOW_SECONDS: Joi.number()
    .integer()
    .positive()
    .default(60),

  BANK_BASE_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .required(),

  BANK_REQUEST_TIMEOUT_MS: Joi.number().integer().positive().default(5000),

  BANK_MAX_RETRIES: Joi.number().integer().min(0).max(2).default(2),

  BANK_WEBHOOK_SECRET: Joi.string().min(16).required(),

  PARTNER_WEBHOOK_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .required(),

  PARTNER_WEBHOOK_SECRET: Joi.string().min(16).required(),

  PARTNER_WEBHOOK_TIMEOUT_MS: Joi.number().integer().positive().default(5000),

  PARTNER_WEBHOOK_MAX_RETRIES: Joi.number().integer().min(0).max(2).default(2),

  AWS_REGION: Joi.string().default('ap-south-1'),

  AWS_ACCESS_KEY_ID: Joi.string().default('test'),

  AWS_SECRET_ACCESS_KEY: Joi.string().default('test'),

  SQS_ENDPOINT: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .default('http://127.0.0.1:4566'),

  SQS_QUEUE_NAME: Joi.string().default('partnerhub-events'),

  PAN_ENCRYPTION_KEY: Joi.string().hex().length(64).required(),
})
  .unknown(true)
  .prefs({
    abortEarly: false,
  });
