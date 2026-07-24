import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WalletsService } from '../wallets/wallets.service';

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly walletsService: WalletsService,
  ) {}

  async search(number: string, searcherIp?: string) {
    const wallet = await this.walletsService.getPublicView(number, false);

    await this.prisma.searchLog.create({
      data: {
        searcherIp,
        searchedNumber: number,
        resultFound: !!wallet,
      },
    });

    if (!wallet) {
      throw new NotFoundException('No public profile found for this number');
    }
    return wallet;
  }
}
