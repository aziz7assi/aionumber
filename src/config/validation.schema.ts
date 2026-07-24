import * as Joi from 'joi';

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().default(3000),
  API_PREFIX: Joi.string().default('api'),
  ALLOWED_ORIGIN: Joi.string().default('*'),

  DATABASE_URL: Joi.string().required(),

  // Either a single REDIS_URL, or discrete REDIS_HOST/PORT/PASSWORD
  // (the latter is the common shape on shared-hosting panels like Hostinger).
  REDIS_URL: Joi.string().optional(),
  REDIS_HOST: Joi.string().optional(),
  REDIS_PORT: Joi.number().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').optional(),

  // Either one shared JWT_SECRET, or the two distinct access/refresh secrets.
  JWT_SECRET: Joi.string().min(8).optional(),
  JWT_ACCESS_SECRET: Joi.string().min(8).optional(),
  JWT_ACCESS_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_SECRET: Joi.string().min(8).optional(),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),

  NUMBER_RESERVATION_TTL_SECONDS: Joi.number().default(900),

  THROTTLE_TTL: Joi.number().default(60),
  THROTTLE_LIMIT: Joi.number().default(100),
  SEARCH_THROTTLE_TTL: Joi.number().default(60),
  SEARCH_THROTTLE_LIMIT: Joi.number().default(30),

  // Lets an external cron (e.g. hPanel Cron Jobs) trigger the expired-reservation
  // sweep on hosts where a long-running in-process scheduler isn't guaranteed.
  INTERNAL_SWEEP_SECRET: Joi.string().min(8).optional(),
})
  .or('REDIS_URL', 'REDIS_HOST')
  .or('JWT_SECRET', 'JWT_ACCESS_SECRET')
  .or('JWT_SECRET', 'JWT_REFRESH_SECRET');
