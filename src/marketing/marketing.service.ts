import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateMarketingConsentDto } from './dto/update-marketing-consent.dto';

@Injectable()
export class MarketingService {
  constructor(private readonly prisma: PrismaService) {}

  async getMine(userId: string) {
    const existing = await this.prisma.marketingConsent.findUnique({
      where: { userId },
    });
    if (existing) {
      return existing;
    }
    return this.prisma.marketingConsent.create({
      data: { userId, optedIn: false },
    });
  }

  async updateMine(userId: string, dto: UpdateMarketingConsentDto) {
    const now = new Date();
    return this.prisma.marketingConsent.upsert({
      where: { userId },
      create: {
        userId,
        optedIn: dto.optedIn,
        region: dto.region,
        consentedAt: dto.optedIn ? now : null,
        revokedAt: dto.optedIn ? null : now,
      },
      update: {
        optedIn: dto.optedIn,
        ...(dto.region !== undefined ? { region: dto.region } : {}),
        ...(dto.optedIn
          ? { consentedAt: now, revokedAt: null }
          : { revokedAt: now }),
      },
    });
  }
}
