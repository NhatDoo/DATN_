import { NestFactory } from '@nestjs/core';
import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });
  app.enableCors({ origin: process.env.FRONTEND_URL ?? 'http://localhost:8080' });
  app.setGlobalPrefix('api/v1', {
    exclude: [
      { path: 'api/payment/vnpay/return', method: RequestMethod.GET },
      { path: 'api/payment/vnpay/ipn', method: RequestMethod.GET },
    ],
  });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
  );
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Course Platform API')
    .setDescription(
      [
        'Mini learning platform API.',
        '',
        '## Kịch bản thử nghiệm Swagger',
        '1. **Đăng ký và xác nhận:** `POST /auth/register` -> lấy liên kết trong email -> `POST /auth/verify-email`.',
        '2. **Đăng nhập:** `POST /auth/login`, copy `accessToken` -> nút Authorize -> nhập `Bearer <accessToken>`.',
        '3. **Giảng viên tạo khóa học:** `POST /courses` -> `POST /courses/:courseId/sections` -> `POST /courses/sections/:sectionId/lessons` -> xuất bản khóa học.',
        '4. **Học khóa học:** đăng nhập học viên -> `POST /learning/enrollments` -> xem playback -> `PATCH /learning/lessons/:lessonId/progress` -> khi đạt đủ tiến độ làm quiz.',
        '5. **Quiz và chứng chỉ:** `POST /learning/quizzes/:quizId/attempts`; hệ thống cấp certificate khi đáp ứng điều kiện.',
        '6. **Thống kê giảng viên:** đăng nhập giảng viên -> `GET /statistics/me` -> `GET /statistics/me/pdf` để tải báo cáo.',
        '',
        'Thêm prefix `/api/v1` khi gọi trực tiếp API. Swagger UI chạy tại `/docs`.',
      ].join('\n'),
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('auth', 'Đăng ký, đăng nhập, xác nhận email và phiên')
    .addTag('courses', 'Danh mục, quản lý khóa học, bài học và đánh giá')
    .addTag('learning', 'Đăng ký, tiến độ học, quiz và certificate')
    .addTag('statistics', 'Thống kê theo vai trò và báo cáo PDF giảng viên')
    .addTag('media', 'Upload media/tài liệu và phát playback')
    .addTag('payments', 'Thanh toán và hoàn tiền')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));
  await app.listen(Number(process.env.PORT ?? 3000), '0.0.0.0');
}
await bootstrap();
