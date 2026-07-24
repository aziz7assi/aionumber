import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from 'nestjs-throttler-storage-redis';

import configuration from './config/configuration';
import { validationSchema } from './config/validation.schema';

import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { buildRedisClient } from './redis/build-redis-client';

import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { WalletsModule } from './wallets/wallets.module';
import { NumbersModule } from './numbers/numbers.module';
import { ContactEntriesModule } from './contact-entries/contact-entries.module';
import { SearchModule } from './search/search.module';
import { MarketingModule } from './marketing/marketing.module';
import { AdminModule } from './admin/admin.module';
import { InternalModule } from './internal/internal.module';

import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validationSchema,
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            name: 'default',
            ttl: (config.get<number>('throttle.ttl') as number) * 1000,
            limit: config.get<number>('throttle.limit') as number,
          },
          {
            name: 'search',
            ttl: (config.get<number>('throttle.searchTtl') as number) * 1000,
            limit: config.get<number>('throttle.searchLimit') as number,
          },
        ],
        storage: new ThrottlerStorageRedisService(buildRedisClient(config)),
      }),
    }),
    PrismaModule,
    RedisModule,
    AuthModule,
    UsersModule,
    WalletsModule,
    NumbersModule,
    ContactEntriesModule,
    SearchModule,
    MarketingModule,
    AdminModule,
    InternalModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
