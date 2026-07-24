import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateContactEntryDto } from './dto/create-contact-entry.dto';
import { UpdateContactEntryDto } from './dto/update-contact-entry.dto';

@Injectable()
export class ContactEntriesService {
  constructor(private readonly prisma: PrismaService) {}

  private async getWalletOrThrow(userId: string) {
    const wallet = await this.prisma.wallet.findUnique({ where: { userId } });
    if (!wallet) {
      throw new NotFoundException('Wallet not found');
    }
    return wallet;
  }

  async findMine(userId: string) {
    const wallet = await this.getWalletOrThrow(userId);
    return this.prisma.contactEntry.findMany({
      where: { walletId: wallet.id },
      orderBy: { createdAt: 'asc' },
    });
  }

  async create(userId: string, dto: CreateContactEntryDto) {
    const wallet = await this.getWalletOrThrow(userId);
    return this.prisma.contactEntry.create({
      data: { ...dto, walletId: wallet.id },
    });
  }

  private async getOwnedEntryOrThrow(userId: string, id: string) {
    const entry = await this.prisma.contactEntry.findUnique({
      where: { id },
      include: { wallet: true },
    });
    if (!entry) {
      throw new NotFoundException('Contact entry not found');
    }
    if (entry.wallet.userId !== userId) {
      throw new ForbiddenException('This contact entry does not belong to you');
    }
    return entry;
  }

  async update(userId: string, id: string, dto: UpdateContactEntryDto) {
    await this.getOwnedEntryOrThrow(userId, id);
    return this.prisma.contactEntry.update({ where: { id }, data: dto });
  }

  async remove(userId: string, id: string) {
    await this.getOwnedEntryOrThrow(userId, id);
    await this.prisma.contactEntry.delete({ where: { id } });
    return { id };
  }
}
