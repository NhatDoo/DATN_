import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { EmailService } from './email.service.js';
import { LoginDto, RegisterDto } from './auth.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly emailService: EmailService,
  ) {}

  async register(dto: RegisterDto) {
    const role = dto.role;
    const token = randomBytes(32).toString('hex');
    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email.toLowerCase(),
          name: dto.name,
          passwordHash: await bcrypt.hash(dto.password, 12),
          role,
          emailVerificationTokenHash: this.hashVerificationToken(token),
          emailVerificationExpiresAt: this.verificationExpiry(),
          emailVerificationSentAt: new Date(),
        },
        select: { email: true },
      });
      await this.emailService.sendVerificationEmail(user.email, token);
      return {
        message: 'Tài khoản đã được tạo. Vui lòng kiểm tra email để xác nhận.',
        email: user.email,
      };
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (
      !user ||
      user.role !== dto.role ||
      !(await bcrypt.compare(dto.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (!user.emailVerifiedAt) {
      throw new UnauthorizedException('Vui lòng xác nhận email trước khi đăng nhập');
    }
    const { passwordHash: _, ...safeUser } = user;
    return this.createSession(safeUser);
  }

  async verifyEmail(token: string) {
    const now = new Date();
    const result = await this.prisma.user.updateMany({
      where: {
        emailVerificationTokenHash: this.hashVerificationToken(token),
        emailVerificationExpiresAt: { gt: now },
        emailVerifiedAt: null,
      },
      data: {
        emailVerifiedAt: now,
        emailVerificationTokenHash: null,
        emailVerificationExpiresAt: null,
      },
    });
    if (result.count !== 1) {
      throw new UnauthorizedException('Liên kết xác nhận không hợp lệ hoặc đã hết hạn');
    }
    return { message: 'Tài khoản đã được xác nhận. Bạn có thể đăng nhập.' };
  }

  async resendVerification(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true, email: true, emailVerifiedAt: true, emailVerificationSentAt: true },
    });
    const now = new Date();
    const cooldownBefore = new Date(now.getTime() - 60 * 1000);
    if (
      user &&
      !user.emailVerifiedAt &&
      (!user.emailVerificationSentAt || user.emailVerificationSentAt <= cooldownBefore)
    ) {
      const token = randomBytes(32).toString('hex');
      const updated = await this.prisma.user.updateMany({
        where: {
          id: user.id,
          emailVerifiedAt: null,
          OR: [
            { emailVerificationSentAt: null },
            { emailVerificationSentAt: { lte: cooldownBefore } },
          ],
        },
        data: {
          emailVerificationTokenHash: this.hashVerificationToken(token),
          emailVerificationExpiresAt: this.verificationExpiry(),
          emailVerificationSentAt: now,
        },
      });
      if (updated.count === 1) {
        await this.emailService.sendVerificationEmail(user.email, token);
      }
    }
    return { message: 'Nếu email thuộc tài khoản chưa xác nhận, hướng dẫn sẽ được gửi lại.' };
  }

  updatePresence(userId: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { lastSeenAt: new Date() },
      select: { lastSeenAt: true },
    });
  }

  private async createSession(user: {
    id: string;
    email: string;
    name: string;
    role: UserRole;
  }) {
    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
    return { accessToken, user };
  }

  private hashVerificationToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private verificationExpiry() {
    return new Date(Date.now() + 24 * 60 * 60 * 1000);
  }
}
