import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Visibility, WalletStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateWalletDto } from './dto/update-wallet.dto';

@Injectable()
export class WalletsService {
  constructor(private readonly prisma: PrismaService) {}

  createForUser(
    userId: string,
    aioNumber: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    return client.wallet.create({
      data: {
        userId,
        aioNumber,
        visibility: Visibility.PUBLIC,
        status: WalletStatus.ACTIVE,
      },
    });
  }

  async getMine(userId: string) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
      include: { contactEntries: true },
    });
    if (!wallet) {
      throw new NotFoundException('Wallet not found');
    }
    return wallet;
  }

  async updateMine(userId: string, dto: UpdateWalletDto) {
    await this.getMine(userId);
    return this.prisma.wallet.update({
      where: { userId },
      data: dto,
    });
  }

  /**
   * Returns the public-facing view of a wallet.
   * `viaDirectLink` widens contact-entry visibility to include LINK_ONLY;
   * general (non-direct-link) access only ever sees PUBLIC fields.
   * PRIVATE wallets and suspended wallets are never exposed here.
   */
  async getPublicView(aioNumber: string, viaDirectLink: boolean) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { aioNumber },
      include: { contactEntries: true },
    });

    if (!wallet || wallet.status !== WalletStatus.ACTIVE) {
      return null;
    }

    const allowedWalletVisibility: Visibility[] = viaDirectLink
      ? [Visibility.PUBLIC, Visibility.LINK_ONLY]
      : [Visibility.PUBLIC];

    if (!allowedWalletVisibility.includes(wallet.visibility)) {
      return null;
    }

    const allowedEntryVisibility: Visibility[] = viaDirectLink
      ? [Visibility.PUBLIC, Visibility.LINK_ONLY]
      : [Visibility.PUBLIC];

    return {
      aioNumber: wallet.aioNumber,
      displayName: wallet.displayName,
      bio: wallet.bio,
      address: wallet.address,
      workField: wallet.workField,
      contactEntries: wallet.contactEntries
        .filter((entry) => allowedEntryVisibility.includes(entry.visibility))
        .map((entry) => ({
          type: entry.type,
          value: entry.value,
          label: entry.label,
        })),
    };
  }
}
