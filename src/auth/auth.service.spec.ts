import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { WalletsService } from '../wallets/wallets.service';
import { NumbersService } from '../numbers/numbers.service';

describe('AuthService', () => {
  let authService: AuthService;
  let prisma: {
    $transaction: jest.Mock;
    user: { create: jest.Mock };
  };
  let usersService: Partial<Record<keyof UsersService, jest.Mock>>;
  let walletsService: Partial<Record<keyof WalletsService, jest.Mock>>;
  let numbersService: Partial<Record<keyof NumbersService, jest.Mock>>;
  let jwtService: Partial<Record<keyof JwtService, jest.Mock>>;
  let configService: Partial<Record<keyof ConfigService, jest.Mock>>;

  const mockUser = {
    id: 'user-1',
    phone: '+966500000000',
    passwordHash: '',
    role: 'USER',
  };

  beforeEach(async () => {
    mockUser.passwordHash = await bcrypt.hash('StrongPass123', 10);

    prisma = {
      $transaction: jest.fn(),
      user: { create: jest.fn() },
    };
    usersService = {
      findByPhone: jest.fn(),
      findById: jest.fn(),
      sanitize: jest.fn((u) => u),
    };
    walletsService = { createForUser: jest.fn() };
    numbersService = { generateStandardNumber: jest.fn() };
    jwtService = {
      signAsync: jest.fn().mockResolvedValue('signed-token'),
      verifyAsync: jest.fn(),
    };
    configService = {
      get: jest.fn((key: string) => {
        const values: Record<string, string> = {
          'jwt.accessSecret': 'access-secret',
          'jwt.accessExpiresIn': '15m',
          'jwt.refreshSecret': 'refresh-secret',
          'jwt.refreshExpiresIn': '7d',
        };
        return values[key];
      }),
    };

    authService = new AuthService(
      prisma as unknown as PrismaService,
      usersService as unknown as UsersService,
      walletsService as unknown as WalletsService,
      numbersService as unknown as NumbersService,
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
    );
  });

  describe('register', () => {
    it('throws ConflictException if phone already registered', async () => {
      (usersService.findByPhone as jest.Mock).mockResolvedValue(mockUser);

      await expect(
        authService.register({ phone: mockUser.phone, password: 'x' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('creates a user, a standard number, a wallet and returns tokens', async () => {
      (usersService.findByPhone as jest.Mock).mockResolvedValue(null);

      const tx = {
        user: { create: jest.fn().mockResolvedValue(mockUser) },
        marketingConsent: { create: jest.fn().mockResolvedValue({}) },
      };
      prisma.$transaction.mockImplementation((cb: any) => cb(tx));
      (numbersService.generateStandardNumber as jest.Mock).mockResolvedValue(
        '000123',
      );
      (walletsService.createForUser as jest.Mock).mockResolvedValue({});

      const result = await authService.register({
        phone: mockUser.phone,
        password: 'StrongPass123',
      });

      expect(numbersService.generateStandardNumber).toHaveBeenCalledWith(
        mockUser.id,
        tx,
      );
      expect(walletsService.createForUser).toHaveBeenCalledWith(
        mockUser.id,
        '000123',
        tx,
      );
      expect(result.accessToken).toBe('signed-token');
      expect(result.refreshToken).toBe('signed-token');
    });
  });

  describe('login', () => {
    it('throws UnauthorizedException when the user does not exist', async () => {
      (usersService.findByPhone as jest.Mock).mockResolvedValue(null);

      await expect(
        authService.login({ phone: mockUser.phone, password: 'whatever' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('throws UnauthorizedException on wrong password', async () => {
      (usersService.findByPhone as jest.Mock).mockResolvedValue(mockUser);

      await expect(
        authService.login({ phone: mockUser.phone, password: 'wrong' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('returns tokens on valid credentials', async () => {
      (usersService.findByPhone as jest.Mock).mockResolvedValue(mockUser);

      const result = await authService.login({
        phone: mockUser.phone,
        password: 'StrongPass123',
      });

      expect(result.accessToken).toBe('signed-token');
      expect(result.refreshToken).toBe('signed-token');
    });
  });

  describe('refresh', () => {
    it('throws UnauthorizedException when the token is invalid', async () => {
      (jwtService.verifyAsync as jest.Mock).mockRejectedValue(new Error('bad'));

      await expect(authService.refresh('bad-token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('throws UnauthorizedException when the user no longer exists', async () => {
      (jwtService.verifyAsync as jest.Mock).mockResolvedValue({
        sub: mockUser.id,
      });
      (usersService.findById as jest.Mock).mockResolvedValue(null);

      await expect(authService.refresh('valid-token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('returns new tokens for a valid refresh token', async () => {
      (jwtService.verifyAsync as jest.Mock).mockResolvedValue({
        sub: mockUser.id,
      });
      (usersService.findById as jest.Mock).mockResolvedValue(mockUser);

      const result = await authService.refresh('valid-token');

      expect(result.accessToken).toBe('signed-token');
      expect(result.refreshToken).toBe('signed-token');
    });
  });
});
