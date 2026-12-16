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
})
  .unknown(true)
  .prefs({
    abortEarly: false,
  });
