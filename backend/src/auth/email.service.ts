import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';

@Injectable()
export class EmailService {
  constructor(private readonly config: ConfigService) {}

  async sendVerificationEmail(email: string, token: string) {
    const host = this.config.get<string>('SMTP_HOST');
    const from = this.config.get<string>('SMTP_FROM');
    if (!host || !from) {
      throw new ServiceUnavailableException('Email delivery is not configured');
    }

    const port = Number(this.config.get<string>('SMTP_PORT') ?? 587);
    const secureSetting = this.config.get<string>('SMTP_SECURE');
    const authUser = this.config.get<string>('SMTP_USER');
    const authPassword = this.config.get<string>('SMTP_PASSWORD');
    const frontendUrl = this.config
      .get<string>('FRONTEND_URL', 'http://localhost:8080')
      .replace(/\/$/, '');
    const verificationUrl = `${frontendUrl}/verify-email?token=${encodeURIComponent(token)}`;

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: secureSetting ? secureSetting === 'true' : port === 465,
      ...(authUser && authPassword ? { auth: { user: authUser, pass: authPassword } } : {}),
    });

    try {
      await transporter.sendMail({
        from,
        to: email,
        subject: 'Xác nhận tài khoản Học Mở',
        text: `Xác nhận tài khoản của bạn tại đây: ${verificationUrl}\nLiên kết có hiệu lực trong 24 giờ.`,
        html: `<p>Chào bạn,</p><p>Vui lòng xác nhận địa chỉ email để kích hoạt tài khoản Học Mở.</p><p><a href="${verificationUrl}">Xác nhận tài khoản</a></p><p>Liên kết có hiệu lực trong 24 giờ.</p>`,
      });
    } catch {
      throw new ServiceUnavailableException('Unable to deliver verification email');
    }
  }
}