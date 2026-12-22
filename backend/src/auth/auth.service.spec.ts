import { UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import { EmailService } from './email.service.js';

describe('AuthService email verification', () => {
  it('creates an unverified account and emails a token without issuing a session', async () => {
    const createUser = vi.fn().mockResolvedValue({ email: 'learner@example.com' });
    const sendVerificationEmail = vi.fn().mockResolvedValue(undefined);
    const signAsync = vi.fn();
    const prisma = { user: { create: createUser } } as unknown as PrismaService;
    const emailService = { sendVerificationEmail } as unknown as EmailService;
    const service = new AuthService(prisma, { signAsync } as never, emailService);

    const result = await service.register({
      name: 'Learner',
      email: 'Learner@Example.com',
      password: 'password123',
      role: UserRole.STUDENT,
    });
    const createInput = createUser.mock.calls[0]![0] as {
      data: { emailVerificationTokenHash: string; emailVerificationExpiresAt: Date };
    };
    const sentToken = sendVerificationEmail.mock.calls[0]![1] as string;

    expect(result).toHaveProperty('email', 'learner@example.com');
    expect(result).not.toHaveProperty('accessToken');
    expect(createInput.data.emailVerificationTokenHash).toBe(
      createHash('sha256').update(sentToken).digest('hex'),
    );
    expect(createInput.data.emailVerificationExpiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(signAsync).not.toHaveBeenCalled();
  });

  it('consumes a valid verification token once', async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const prisma = { user: { updateMany } } as unknown as PrismaService;
    const service = new AuthService(prisma, {} as never, {} as EmailService);

    await expect(service.verifyEmail('one-time-token')).resolves.toHaveProperty('message');
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          emailVerificationTokenHash: createHash('sha256').update('one-time-token').digest('hex'),
        }),
        data: expect.objectContaining({ emailVerificationTokenHash: null }),
      }),
    );
  });

  it('rejects login until the account email is verified', async () => {
    const passwordHash = await bcrypt.hash('password123', 4);
    const findUnique = vi.fn().mockResolvedValue({
      id: 'user-id',
      email: 'learner@example.com',
      name: 'Learner',
      passwordHash,
      role: UserRole.STUDENT,
      emailVerifiedAt: null,
    });
    const prisma = { user: { findUnique } } as unknown as PrismaService;
    const service = new AuthService(prisma, {} as never, {} as EmailService);

    await expect(
      service.login({ email: 'learner@example.com', password: 'password123', role: UserRole.STUDENT }),
    ).rejects.toThrow('Vui lòng xác nhận email trước khi đăng nhập');
  });
});