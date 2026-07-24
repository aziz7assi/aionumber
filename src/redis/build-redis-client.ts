import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/**
 * Builds an ioredis client from either a single REDIS_URL or discrete
 * REDIS_HOST/REDIS_PORT/REDIS_PASSWORD (the shape typically available on
 * shared-hosting panels such as Hostinger's).
 */
export function buildRedisClient(configService: ConfigService): Redis {
  const url = configService.get<string>('redis.url');
  if (url) {
    return new Redis(url);
  }

  return new Redis({
    host: configService.get<string>('redis.host'),
    port: configService.get<number>('redis.port'),
    password: configService.get<string>('redis.password'),
  });
}
