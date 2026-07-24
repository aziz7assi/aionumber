import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CampaignStatus, NumberStatus, NumberTier } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { CreateNumberDto } from './dto/create-number.dto';
import { UpdateNumberTierDto } from './dto/update-number-tier.dto';
import { AdminNumbersQueryDto } from './dto/admin-numbers-query.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { CreateCampaignDto } from './dto/create-campaign.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
  ) {}

  async listUsers(query: ListUsersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        include: { wallet: true },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count(),
    ]);

    return {
      items: users.map((user) => ({
        ...this.usersService.sanitize(user),
        wallet: user.wallet
          ? { aioNumber: user.wallet.aioNumber, status: user.wallet.status }
          : null,
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async listNumbers(query: AdminNumbersQueryDto) {
    return this.prisma.numberPool.findMany({
      where: {
        ...(query.tier ? { tier: query.tier } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createNumber(dto: CreateNumberDto) {
    const existing = await this.prisma.numberPool.findUnique({
      where: { number: dto.number },
    });
    if (existing) {
      throw new ConflictException('This number already exists in the pool');
    }
    return this.prisma.numberPool.create({
      data: {
        number: dto.number,
        tier: dto.tier,
        price: dto.tier === NumberTier.STANDARD ? null : dto.price,
        status: NumberStatus.AVAILABLE,
      },
    });
  }

  async updateNumberTier(id: string, dto: UpdateNumberTierDto) {
    const entry = await this.prisma.numberPool.findUnique({ where: { id } });
    if (!entry) {
      throw new NotFoundException('Number not found');
    }
    return this.prisma.numberPool.update({
      where: { id },
      data: {
        tier: dto.tier,
        price: dto.tier === NumberTier.STANDARD ? null : dto.price,
      },
    });
  }

  async createCampaign(adminId: string, dto: CreateCampaignDto) {
    return this.prisma.campaign.create({
      data: {
        title: dto.title,
        message: dto.message,
        targetRegion: dto.targetRegion,
        createdByAdminId: adminId,
        status: CampaignStatus.DRAFT,
      },
    });
  }

  async sendCampaign(id: string) {
    const campaign = await this.prisma.campaign.findUnique({ where: { id } });
    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }
    if (campaign.status !== CampaignStatus.DRAFT) {
      throw new ConflictException('Only DRAFT campaigns can be sent');
    }

    const recipientsCount = await this.prisma.marketingConsent.count({
      where: {
        optedIn: true,
        ...(campaign.targetRegion ? { region: campaign.targetRegion } : {}),
      },
    });

    const sent = await this.prisma.campaign.update({
      where: { id },
      data: { status: CampaignStatus.SENT, sentAt: new Date() },
    });

    return { ...sent, recipientsCount };
  }
}
