import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { REDIS_CLIENT } from './redis.constants';
import { buildRedisClient } from './build-redis-client';

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => buildRedisClient(configService),
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
