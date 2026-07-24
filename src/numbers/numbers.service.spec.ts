import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NumberStatus, NumberTier, Prisma } from '@prisma/client';
import { NumbersService } from './numbers.service';
import { PrismaService } from '../prisma/prisma.service';

function p2002() {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '5.22.0',
  });
}

describe('NumbersService', () => {
  let service: NumbersService;
  let prisma: {
    numberPool: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let redis: { get: jest.Mock; set: jest.Mock; keys: jest.Mock; del: jest.Mock };

  beforeEach(() => {
    prisma = {
      numberPool: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    redis = {
      get: jest.fn(),
      set: jest.fn(),
      keys: jest.fn().mockResolvedValue([]),
      del: jest.fn(),
    };
    const configService = {
      get: jest.fn().mockReturnValue(900),
    } as unknown as ConfigService;

    service = new NumbersService(
      prisma as unknown as PrismaService,
      configService,
      redis as any,
    );
  });

  describe('generateStandardNumber', () => {
    it('creates a STANDARD number on the first attempt', async () => {
      prisma.numberPool.create.mockResolvedValue({ number: '000123' });

      const result = await service.generateStandardNumber('user-1');

      expect(result).toBe('000123');
      expect(prisma.numberPool.create).toHaveBeenCalledTimes(1);
    });

    it('retries on a unique constraint collision', async () => {
      prisma.numberPool.create
        .mockRejectedValueOnce(p2002())
        .mockResolvedValueOnce({ number: '000999' });

      const result = await service.generateStandardNumber('user-1');

      expect(result).toBe('000999');
      expect(prisma.numberPool.create).toHaveBeenCalledTimes(2);
    });
  });

  describe('reserve', () => {
    it('throws NotFoundException when the number does not exist', async () => {
      prisma.numberPool.findUnique.mockResolvedValue(null);

      await expect(service.reserve('user-1', '000777')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('throws BadRequestException for STANDARD numbers', async () => {
      prisma.numberPool.findUnique.mockResolvedValue({
        id: 'n1',
        tier: NumberTier.STANDARD,
        status: NumberStatus.AVAILABLE,
      });

      await expect(service.reserve('user-1', '000777')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('throws ConflictException when the number is not AVAILABLE', async () => {
      prisma.numberPool.findUnique.mockResolvedValue({
        id: 'n1',
        tier: NumberTier.GOLD,
        status: NumberStatus.SOLD,
      });

      await expect(service.reserve('user-1', '000777')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('reserves an AVAILABLE PREMIUM/GOLD number', async () => {
      prisma.numberPool.findUnique.mockResolvedValue({
        id: 'n1',
        tier: NumberTier.GOLD,
        status: NumberStatus.AVAILABLE,
      });
      prisma.numberPool.update.mockResolvedValue({
        id: 'n1',
        status: NumberStatus.RESERVED,
      });

      const result = await service.reserve('user-1', '000777');

      expect(prisma.numberPool.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'n1' },
          data: expect.objectContaining({ status: NumberStatus.RESERVED }),
        }),
      );
      expect(result.status).toBe(NumberStatus.RESERVED);
    });
  });

  describe('confirmPayment', () => {
    const baseEntry = {
      id: 'n1',
      number: '000777',
      status: NumberStatus.RESERVED,
      reservedByUserId: 'user-1',
      reservationExpiresAt: new Date(Date.now() + 60_000),
    };

    it('throws NotFoundException when the number does not exist', async () => {
      prisma.numberPool.findUnique.mockResolvedValue(null);
      await expect(
        service.confirmPayment('user-1', '000777'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws ConflictException when not RESERVED', async () => {
      prisma.numberPool.findUnique.mockResolvedValue({
        ...baseEntry,
        status: NumberStatus.AVAILABLE,
      });
      await expect(
        service.confirmPayment('user-1', '000777'),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('throws ForbiddenException when reserved by another user', async () => {
      prisma.numberPool.findUnique.mockResolvedValue({
        ...baseEntry,
        reservedByUserId: 'someone-else',
      });
      await expect(
        service.confirmPayment('user-1', '000777'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('throws GoneException when the reservation has expired', async () => {
      prisma.numberPool.findUnique.mockResolvedValue({
        ...baseEntry,
        reservationExpiresAt: new Date(Date.now() - 1000),
      });
      await expect(
        service.confirmPayment('user-1', '000777'),
      ).rejects.toBeInstanceOf(GoneException);
    });

    it('marks the number SOLD and assigns it to the wallet on success', async () => {
      prisma.numberPool.findUnique.mockResolvedValue(baseEntry);
      const tx = {
        numberPool: {
          update: jest.fn().mockResolvedValue({
            ...baseEntry,
            status: NumberStatus.SOLD,
          }),
        },
        wallet: { update: jest.fn().mockResolvedValue({}) },
      };
      prisma.$transaction.mockImplementation((cb: any) => cb(tx));

      const result = await service.confirmPayment('user-1', '000777');

      expect(tx.wallet.update).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        data: { aioNumber: '000777' },
      });
      expect(result.status).toBe(NumberStatus.SOLD);
    });
  });

  describe('listAvailable', () => {
    it('returns cached results without querying the database', async () => {
      redis.get.mockResolvedValue(JSON.stringify([{ number: '000001' }]));

      const result = await service.listAvailable();

      expect(result).toEqual([{ number: '000001' }]);
    });

    it('queries the database and caches the result on a cache miss', async () => {
      redis.get.mockResolvedValue(null);
      (prisma as any).numberPool.findMany = jest
        .fn()
        .mockResolvedValue([{ number: '000002' }]);

      const result = await service.listAvailable(NumberTier.GOLD);

      expect(result).toEqual([{ number: '000002' }]);
      expect(redis.set).toHaveBeenCalled();
    });
  });

  describe('releaseExpiredReservations', () => {
    it('invalidates the available-numbers cache when reservations are released', async () => {
      prisma.numberPool.updateMany.mockResolvedValue({ count: 2 });
      redis.keys.mockResolvedValue(['numbers:available:ALL']);

      await service.releaseExpiredReservations();

      expect(redis.del).toHaveBeenCalledWith('numbers:available:ALL');
    });

    it('does nothing when there are no expired reservations', async () => {
      prisma.numberPool.updateMany.mockResolvedValue({ count: 0 });

      await service.releaseExpiredReservations();

      expect(redis.keys).not.toHaveBeenCalled();
    });
  });
});
