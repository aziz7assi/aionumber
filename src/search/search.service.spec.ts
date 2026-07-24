import { NotFoundException } from '@nestjs/common';
import { SearchService } from './search.service';
import { PrismaService } from '../prisma/prisma.service';
import { WalletsService } from '../wallets/wallets.service';

describe('SearchService', () => {
  let service: SearchService;
  let prisma: { searchLog: { create: jest.Mock } };
  let walletsService: { getPublicView: jest.Mock };

  beforeEach(() => {
    prisma = { searchLog: { create: jest.fn().mockResolvedValue({}) } };
    walletsService = { getPublicView: jest.fn() };

    service = new SearchService(
      prisma as unknown as PrismaService,
      walletsService as unknown as WalletsService,
    );
  });

  it('returns the public wallet view and logs a found search', async () => {
    const publicWallet = { aioNumber: '000222', displayName: 'Aziz' };
    walletsService.getPublicView.mockResolvedValue(publicWallet);

    const result = await service.search('000222', '127.0.0.1');

    expect(result).toBe(publicWallet);
    expect(walletsService.getPublicView).toHaveBeenCalledWith('000222', false);
    expect(prisma.searchLog.create).toHaveBeenCalledWith({
      data: {
        searcherIp: '127.0.0.1',
        searchedNumber: '000222',
        resultFound: true,
      },
    });
  });

  it('throws NotFoundException and logs a miss when no wallet is found', async () => {
    walletsService.getPublicView.mockResolvedValue(null);

    await expect(service.search('999999', '127.0.0.1')).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(prisma.searchLog.create).toHaveBeenCalledWith({
      data: {
        searcherIp: '127.0.0.1',
        searchedNumber: '999999',
        resultFound: false,
      },
    });
  });
});
