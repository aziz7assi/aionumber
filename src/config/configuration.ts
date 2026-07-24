export default () => ({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  apiPrefix: process.env.API_PREFIX || 'api',
  allowedOrigin: process.env.ALLOWED_ORIGIN || '*',

  database: {
    url: process.env.DATABASE_URL,
  },

  // Either REDIS_URL, or discrete REDIS_HOST/PORT/PASSWORD (common on
  // shared-hosting panels) — redis.module.ts picks whichever is set.
  redis: {
    url: process.env.REDIS_URL,
    host: process.env.REDIS_HOST,
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
  },

  jwt: {
    // A single JWT_SECRET (if that's all that's set) backs both tokens;
    // distinct JWT_ACCESS_SECRET/JWT_REFRESH_SECRET take priority when present.
    accessSecret: process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshSecret: process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },

  internal: {
    sweepSecret: process.env.INTERNAL_SWEEP_SECRET,
  },

  numbers: {
    reservationTtlSeconds: parseInt(
      process.env.NUMBER_RESERVATION_TTL_SECONDS || '900',
      10,
    ),
  },

  throttle: {
    ttl: parseInt(process.env.THROTTLE_TTL || '60', 10),
    limit: parseInt(process.env.THROTTLE_LIMIT || '100', 10),
    searchTtl: parseInt(process.env.SEARCH_THROTTLE_TTL || '60', 10),
    searchLimit: parseInt(process.env.SEARCH_THROTTLE_LIMIT || '30', 10),
  },
});
