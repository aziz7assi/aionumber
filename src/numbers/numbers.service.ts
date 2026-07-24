import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NumberStatus, NumberTier, Prisma } from '@prisma/client';
import Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.constants';

const STANDARD_NUMBER_LENGTH = 6;
const MAX_GENERATION_ATTEMPTS = 10;
const AVAILABLE_CACHE_TTL_SECONDS = 30;

@Injectable()
export class NumbersService {
  private readonly logger = new Logger(NumbersService.name);
  private readonly reservationTtlSeconds: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {
    this.reservationTtlSeconds = this.configService.get<number>(
      'numbers.reservationTtlSeconds',
    ) as number;
  }

  private randomNumberCandidate(): string {
    const max = 10 ** STANDARD_NUMBER_LENGTH;
    return Math.floor(Math.random() * max)
      .toString()
      .padStart(STANDARD_NUMBER_LENGTH, '0');
  }

  /**
   * Allocates a free, randomly generated STANDARD number and marks it SOLD
   * for the given user. Retries on collision since uniqueness is only
   * guaranteed by the DB constraint.
   */
  async generateStandardNumber(
    userId: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<string> {
    for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt++) {
      const candidate = this.randomNumberCandidate();
      try {
        const created = await client.numberPool.create({
          data: {
            number: candidate,
            tier: NumberTier.STANDARD,
            status: NumberStatus.SOLD,
            reservedByUserId: userId,
            reservedAt: new Date(),
          },
        });
        return created.number;
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          continue;
        }
        throw error;
      }
    }
    throw new ConflictException(
      'Could not generate a unique number, please try again',
    );
  }

  async listAvailable(tier?: NumberTier) {
    const cacheKey = `numbers:available:${tier ?? 'ALL'}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const numbers = await this.prisma.numberPool.findMany({
      where: {
        status: NumberStatus.AVAILABLE,
        ...(tier ? { tier } : {}),
      },
      select: { id: true, number: true, tier: true, price: true },
      orderBy: { createdAt: 'asc' },
    });

    await this.redis.set(
      cacheKey,
      JSON.stringify(numbers),
      'EX',
      AVAILABLE_CACHE_TTL_SECONDS,
    );
    return numbers;
  }

  private async invalidateAvailableCache() {
    const keys = await this.redis.keys('numbers:available:*');
    if (keys.length) {
      await this.redis.del(...keys);
    }
  }

  async reserve(userId: string, number: string) {
    const entry = await this.prisma.numberPool.findUnique({
      where: { number },
    });
    if (!entry) {
      throw new NotFoundException('Number not found');
    }
    if (entry.tier === NumberTier.STANDARD) {
      throw new BadRequestException(
        'Standard numbers are assigned automatically and cannot be reserved',
      );
    }
    if (entry.status !== NumberStatus.AVAILABLE) {
      throw new ConflictException('Number is not available');
    }

    const reservationExpiresAt = new Date(
      Date.now() + this.reservationTtlSeconds * 1000,
    );

    const updated = await this.prisma.numberPool.update({
      where: { id: entry.id },
      data: {
        status: NumberStatus.RESERVED,
        reservedByUserId: userId,
        reservedAt: new Date(),
        reservationExpiresAt,
      },
    });

    await this.invalidateAvailableCache();
    return updated;
  }

  async confirmPayment(userId: string, number: string) {
    const entry = await this.prisma.numberPool.findUnique({
      where: { number },
    });
    if (!entry) {
      throw new NotFoundException('Number not found');
    }
    if (entry.status !== NumberStatus.RESERVED) {
      throw new ConflictException('Number is not currently reserved');
    }
    if (entry.reservedByUserId !== userId) {
      throw new ForbiddenException('This reservation belongs to another user');
    }
    if (
      entry.reservationExpiresAt &&
      entry.reservationExpiresAt.getTime() < Date.now()
    ) {
      throw new GoneException(
        'Reservation has expired, please reserve the number again',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const sold = await tx.numberPool.update({
        where: { id: entry.id },
        data: {
          status: NumberStatus.SOLD,
          reservationExpiresAt: null,
        },
      });

      await tx.wallet.update({
        where: { userId },
        data: { aioNumber: sold.number },
      });

      return sold;
    });
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async releaseExpiredReservations() {
    const expired = await this.prisma.numberPool.updateMany({
      where: {
        status: NumberStatus.RESERVED,
        reservationExpiresAt: { lt: new Date() },
      },
      data: {
        status: NumberStatus.AVAILABLE,
        reservedByUserId: null,
        reservedAt: null,
        reservationExpiresAt: null,
      },
    });
    if (expired.count > 0) {
      this.logger.log(`Released ${expired.count} expired number reservation(s)`);
      await this.invalidateAvailableCache();
    }
    return { released: expired.count };
  }
}
