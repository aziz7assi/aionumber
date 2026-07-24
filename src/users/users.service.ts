import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findByPhone(phone: string) {
    return this.prisma.user.findUnique({ where: { phone } });
  }

  findById(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  create(data: Prisma.UserCreateInput) {
    return this.prisma.user.create({ data });
  }

  async updateMe(userId: string, data: { email?: string }) {
    try {
      const user = await this.prisma.user.update({
        where: { id: userId },
        data,
      });
      return this.sanitize(user);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email is already in use');
      }
      throw error;
    }
  }

  async getMe(userId: string) {
    const user = await this.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.sanitize(user);
  }

  sanitize(user: {
    id: string;
    phone: string;
    email: string | null;
    role: string;
    phoneVerified: boolean;
    createdAt: Date;
    updatedAt: Date;
  }) {
    const { id, phone, email, role, phoneVerified, createdAt, updatedAt } =
      user;
    return { id, phone, email, role, phoneVerified, createdAt, updatedAt };
  }
}
