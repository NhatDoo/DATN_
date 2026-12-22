import { Controller, Get, Header, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { Request, Response } from 'express';
import { Public } from '../auth/auth.decorators.js';
import { StatisticsService } from './statistics.service.js';

type StatisticsRequest = Request & { user: { id: string; role: UserRole } };

@ApiTags('statistics')
@Controller('statistics')
export class StatisticsController {
  constructor(private readonly statisticsService: StatisticsService) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'Số liệu tổng hợp công khai của cộng đồng học tập' })
  publicSummary() {
    return this.statisticsService.publicSummary();
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Thống kê theo vai trò của tài khoản hiện tại' })
  me(
    @Req() request: StatisticsRequest,
    @Query('sortBy') sortBy?: string,
    @Query('order') order?: string,
    @Query('period') period?: string,
  ) {
    return this.statisticsService.forUser(request.user, sortBy, order, period);
  }

  @Get('me/pdf')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Xuất báo cáo thống kê chi tiết dành cho giảng viên',
    description:
      'Chỉ giảng viên có thể xuất báo cáo PDF. Báo cáo gồm tổng quan, từng khóa học, doanh thu, hoạt động, học viên, đánh giá và phản hồi gần đây.',
  })
  @ApiProduces('application/pdf')
  @Header('Content-Type', 'application/pdf')
  async instructorPdf(
    @Req() request: StatisticsRequest,
    @Res() response: Response,
    @Query('period') period?: string,
  ) {
    if (request.user.role !== UserRole.INSTRUCTOR) {
      response.status(403).json({ message: 'Chỉ giảng viên mới có thể xuất báo cáo này.' });
      return;
    }
    const pdf = await this.statisticsService.instructorPdf(request.user.id, period);
    response.setHeader('Content-Disposition', 'attachment; filename="thong-ke-giang-vien.pdf"');
    response.send(pdf);
  }
}
