import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { EnrollDto, SubmitQuizDto, UpdateProgressDto } from './learning.dto.js';
import { LearningService } from './learning.service.js';

type AuthRequest = Request & { user: { id: string } };

@ApiTags('learning')
@ApiBearerAuth()
@Controller('learning')
export class LearningController {
  constructor(private readonly learningService: LearningService) {}

  @Post('enrollments')
  @ApiOperation({ summary: 'Đăng ký học khóa học đã xuất bản' })
  enroll(@Body() dto: EnrollDto, @Req() request: AuthRequest) {
    return this.learningService.enroll(request.user.id, dto.courseId);
  }

  @Patch('lessons/:lessonId/progress')
  @ApiOperation({ summary: 'Lưu vị trí video và thời gian học' })
  updateProgress(
    @Param('lessonId') lessonId: string,
    @Body() dto: UpdateProgressDto,
    @Req() request: AuthRequest,
  ) {
    return this.learningService.updateProgress(request.user.id, lessonId, dto);
  }

  @Get('me/courses')
  @ApiOperation({ summary: 'Khóa học đã đăng ký và phần trăm hoàn thành' })
  myCourses(@Req() request: AuthRequest) {
    return this.learningService.myCourses(request.user.id);
  }

  @Get('courses/:courseId/progress')
  @ApiOperation({ summary: 'Tiến độ bài học, bài kiểm tra và chứng chỉ của khóa học' })
  courseProgress(@Param('courseId') courseId: string, @Req() request: AuthRequest) {
    return this.learningService.courseProgress(request.user.id, courseId);
  }

  @Post('quizzes/:quizId/attempts')
  @ApiOperation({ summary: 'Nộp câu trả lời bài kiểm tra đã xuất bản' })
  submitQuiz(
    @Param('quizId') quizId: string,
    @Body() dto: SubmitQuizDto,
    @Req() request: AuthRequest,
  ) {
    return this.learningService.submitQuiz(request.user.id, quizId, dto.answers);
  }

  @Get('me/activity')
  @ApiOperation({ summary: 'Lịch sử tìm kiếm, xem khóa học và học bài' })
  activity(
    @Req() request: AuthRequest,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
  ) {
    return this.learningService.activity(request.user.id, limit);
  }
}