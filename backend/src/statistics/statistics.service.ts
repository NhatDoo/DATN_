import { Injectable } from '@nestjs/common';
import { ActivityType, PaymentStatus, UserRole } from '@prisma/client';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../prisma/prisma.service.js';

const onlineWindowMs = 5 * 60 * 1000;
const activityWindowMs = 30 * 24 * 60 * 60 * 1000;
const sortableMetrics = new Set(['activity', 'revenue', 'reviews', 'enrollments']);
const statisticsPeriods = new Set(['day', 'week', 'month', 'quarter', 'year']);
const periodDays: Record<string, number> = { day: 1, week: 7, month: 30, quarter: 90, year: 365 };

@Injectable()
export class StatisticsService {
  constructor(private readonly prisma: PrismaService) {}

  async instructorPdf(instructorId: string, period = 'month') {
    const normalizedPeriod = statisticsPeriods.has(period) ? period : 'month';
    const statistics = (await this.instructorStatistics(instructorId, 'revenue', 'desc', normalizedPeriod)) as
      | {
          role: UserRole;
          totalRevenue: number;
          activityWindowDays: number;
          courses: Array<{
            title: string;
            status: string;
            activity: number;
            revenue: number;
            reviews: number;
            enrollments: number;
          }>;
          recentReviews: Array<{
            rating: number;
            comment: string;
            course: { title: string };
            user: { name: string };
          }>;
        }
      | { role: UserRole; courses: Array<never>; recentReviews: Array<never>; totalRevenue: number; activityWindowDays: number };

    const regularFont = join(process.cwd(), 'assets/fonts/DejaVuSans.ttf');
    const boldFont = join(process.cwd(), 'assets/fonts/DejaVuSans-Bold.ttf');
    if (!existsSync(regularFont) || !existsSync(boldFont)) {
      throw new Error('Không tìm thấy font Unicode để tạo PDF.');
    }

    const document = new PDFDocument({ size: 'A4', margin: 40, info: { Title: 'Báo cáo thống kê giảng viên' } });
    const chunks: Buffer[] = [];
    const finished = new Promise<Buffer>((resolve, reject) => {
      document.on('data', (chunk: Buffer) => chunks.push(chunk));
      document.on('end', () => resolve(Buffer.concat(chunks)));
      document.on('error', reject);
    });
    document.registerFont('Unicode', regularFont);
    document.registerFont('UnicodeBold', boldFont);
    document.font('Unicode');

    const heading = (text: string) => {
      document.moveDown(0.35).font('UnicodeBold').fontSize(15).fillColor('#202820').text(text);
      document.moveDown(0.18).font('Unicode').fontSize(13);
    };
    const pageWidth = document.page.width - document.page.margins.left - document.page.margins.right;

    document.font('UnicodeBold').fontSize(20).fillColor('#202820').text('BÁO CÁO THỐNG KÊ GIẢNG VIÊN', { align: 'center' });
    document.moveDown(0.25).font('Unicode').fontSize(13).text(`Ngày xuất: ${new Date().toLocaleDateString('vi-VN')}`, { align: 'center' });

    heading('Tổng quan');
    document.font('Unicode').fontSize(13);
    document.text(`Tổng doanh thu: ${statistics.totalRevenue.toLocaleString('vi-VN')} VND`);
    document.text(`Số khóa học: ${statistics.courses.length}`);
    document.text(`Tổng học viên: ${statistics.courses.reduce((sum, course) => sum + course.enrollments, 0)}`);
    document.text(`Tổng đánh giá: ${statistics.courses.reduce((sum, course) => sum + course.reviews, 0)}`);
    document.text(`Cửa sổ hoạt động: ${statistics.activityWindowDays} ngày`);

    heading('Biểu đồ chi tiết theo khóa học');
    const chartCourses = [...statistics.courses].slice(0, 7);
    const maxActivity = Math.max(1, ...chartCourses.map((course) => course.activity));
    const maxEnrollments = Math.max(1, ...chartCourses.map((course) => course.enrollments));
    const maxRevenue = Math.max(1, ...chartCourses.map((course) => course.revenue));
    for (const course of chartCourses) {
      document.font('UnicodeBold').fontSize(13).text(course.title, { width: pageWidth, ellipsis: true });
      const chartWidth = pageWidth - 170;
      const drawBar = (label: string, value: number, maximum: number, color: string) => {
        const y = document.y + 2;
        document.font('Unicode').fontSize(13).fillColor('#202820').text(label, 40, y, { width: 80 });
        document.rect(125, y + 2, chartWidth, 9).fill('#e8ebe3');
        document.rect(125, y + 2, Math.max(value > 0 ? 3 : 0, (value / maximum) * chartWidth), 9).fill(color);
        document.text(String(value), 130 + chartWidth, y, { width: 40, align: 'right' });
        document.moveDown(0.25);
      };
      drawBar('Học viên', course.enrollments, maxEnrollments, '#2e5947');
      drawBar('Hoạt động', course.activity, maxActivity, '#e86f50');
      drawBar('Doanh thu', course.revenue, maxRevenue, '#8ba66a');
      document.moveDown(0.15);
      if (document.y > 760) document.addPage();
    }

    document.addPage();
    heading('Bảng thống kê khóa học');
    const columns = [
      { label: 'Khóa học', x: 40, width: 205 },
      { label: 'Học viên', x: 245, width: 60 },
      { label: 'Hoạt động', x: 305, width: 65 },
      { label: 'Đánh giá', x: 370, width: 60 },
      { label: 'Doanh thu', x: 430, width: 125 },
    ];
    const tableTop = document.y + 8;
    document.rect(40, tableTop - 5, 515, 24).fill('#d8ed75');
    document.fillColor('#202820').font('UnicodeBold').fontSize(13);
    for (const column of columns) document.text(column.label, column.x + 3, tableTop, { width: column.width - 6 });
    let rowY = tableTop + 24;
    for (const course of statistics.courses) {
      const titleHeight = document.heightOfString(course.title, { width: columns[0].width - 6 });
      const rowHeight = Math.max(28, titleHeight + 12);
      if (rowY + rowHeight > 790) {
        document.addPage();
        heading('Bảng thống kê khóa học (tiếp)');
        rowY = document.y + 8;
      }
      document.rect(40, rowY - 3, 515, rowHeight).fillAndStroke('#ffffff', '#dedfd6');
      document.fillColor('#202820').font('Unicode').fontSize(13);
      document.text(course.title, 43, rowY + 4, { width: columns[0].width - 6 });
      document.text(String(course.enrollments), 248, rowY + 4, { width: 54 });
      document.text(String(course.activity), 308, rowY + 4, { width: 59 });
      document.text(String(course.reviews), 373, rowY + 4, { width: 54 });
      document.text(`${course.revenue.toLocaleString('vi-VN')} VND`, 433, rowY + 4, { width: 119 });
      rowY += rowHeight;
    }

    document.addPage();
    heading('Phản hồi gần đây');
    if (statistics.recentReviews.length) {
      for (const review of statistics.recentReviews) {
        document.font('UnicodeBold').fontSize(13).text(`${review.course.title} — ${review.user.name} — ${review.rating}/5 sao`);
        document.moveDown(0.08).font('Unicode').fontSize(13).text(review.comment || '(Không có nội dung)', { width: pageWidth });
        document.moveDown(0.35);
        if (document.y > 760) document.addPage();
      }
    } else {
      document.font('Unicode').fontSize(13).text('Chưa có đánh giá.');
    }

    document.end();
    return finished;
  }

  async publicSummary() {
    const [learners, courses, enrollments] = await Promise.all([
      this.prisma.user.count({ where: { role: UserRole.STUDENT } }),
      this.prisma.course.count({
        where: { status: 'PUBLISHED', deletedAt: null },
      }),
      this.prisma.enrollment.count(),
    ]);
    return { learners, courses, enrollments };
  }

  async forUser(
    user: { id: string; role: UserRole },
    sortBy = 'revenue',
    order = 'desc',
    period = 'month',
  ) {
    const normalizedPeriod = statisticsPeriods.has(period) ? period : 'month';
    if (user.role === UserRole.ADMIN) return this.adminStatistics(normalizedPeriod);
    if (user.role === UserRole.INSTRUCTOR) {
      return this.instructorStatistics(
        user.id,
        sortableMetrics.has(sortBy) ? sortBy : 'revenue',
        order === 'asc' ? 'asc' : 'desc',
        normalizedPeriod,
      );
    }
    return this.studentStatistics(user.id, normalizedPeriod);
  }

  private async adminStatistics(period: string) {
    const since = new Date(Date.now() - periodDays[period] * 24 * 60 * 60 * 1000);
    const [users, courses, periodUsers, periodCourses, onlineUsers] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.course.count({ where: { deletedAt: null } }),
      this.prisma.user.count({ where: { createdAt: { gte: since } } }),
      this.prisma.course.count({ where: { deletedAt: null, createdAt: { gte: since } } }),
      this.prisma.user.count({
        where: { lastSeenAt: { gte: new Date(Date.now() - onlineWindowMs) } },
      }),
    ]);
    return {
      role: UserRole.ADMIN,
      period,
      periodLabel: this.periodLabel(period),
      users,
      courses,
      periodUsers,
      periodCourses,
      onlineUsers,
      onlineWindowMinutes: 5,
    };
  }

  private periodLabel(period: string) {
    return ({ day: 'Theo ngày', week: 'Theo tuần', month: 'Theo tháng', quarter: 'Theo quý', year: 'Theo năm' } as Record<string, string>)[period];
  }

  private async studentStatistics(userId: string, period = 'month') {
    const weeklySince = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const activitySince = new Date(Date.now() - periodDays[period] * 24 * 60 * 60 * 1000);
    const [
      enrollments,
      progress,
      weeklyProgress,
      activityEvents,
      quizAttempts,
      certificates,
    ] = await Promise.all([
      this.prisma.enrollment.findMany({
        where: { userId },
        select: {
          course: {
            select: {
              id: true,
              title: true,
              sections: { select: { lessons: { select: { id: true } } } },
            },
          },
        },
      }),
      this.prisma.learningProgress.findMany({
        where: { userId },
        select: {
          lessonId: true,
          watchedSeconds: true,
          completedAt: true,
          lesson: { select: { section: { select: { courseId: true } } } },
        },
      }),
      this.prisma.activityEvent.findMany({
        where: { userId, type: ActivityType.LESSON_PROGRESS, createdAt: { gte: weeklySince } },
        select: { createdAt: true },
      }),
      this.prisma.activityEvent.findMany({
        where: { userId, type: ActivityType.LESSON_PROGRESS, createdAt: { gte: activitySince } },
        select: { createdAt: true },
      }),
      this.prisma.quizAttempt.findMany({
        where: { userId },
        select: { scorePercent: true, passed: true },
      }),
      this.prisma.certificate.findMany({
        where: { userId },
        select: { id: true, scorePercent: true, issuedAt: true, course: { select: { title: true } } },
        orderBy: { issuedAt: 'desc' },
      }),
    ]);

    const totalLessons = new Set(
      enrollments.flatMap(({ course }) =>
        course.sections.flatMap(({ lessons }) => lessons.map(({ id }) => id)),
      ),
    ).size;
    const completedLessonIds = new Set(
      progress.filter(({ completedAt }) => completedAt).map(({ lessonId }) => lessonId),
    );
    const completedLessons = [...completedLessonIds].filter((lessonId) =>
      enrollments.some(({ course }) =>
        course.sections.some(({ lessons }) => lessons.some(({ id }) => id === lessonId)),
      ),
    ).length;
    const watchedSeconds = progress.reduce((total, item) => total + item.watchedSeconds, 0);

    const courseProgress = enrollments.map(({ course }) => {
      const lessonIds = course.sections.flatMap(({ lessons }) => lessons.map(({ id }) => id));
      const completed = lessonIds.filter((lessonId) => completedLessonIds.has(lessonId)).length;
      const total = lessonIds.length;
      return {
        id: course.id,
        title: course.title,
        completedLessons: completed,
        totalLessons: total,
        progressPercent: total ? Math.round((completed / total) * 100) : 0,
      };
    }).sort((left, right) => right.progressPercent - left.progressPercent);

    const activityByDay = new Map<string, number>();
    for (const event of activityEvents) {
      const key = event.createdAt.toISOString().slice(0, 10);
      activityByDay.set(key, (activityByDay.get(key) ?? 0) + 1);
    }
    const bucketCount = period === 'day' ? 1 : period === 'week' ? 7 : period === 'month' ? 30 : period === 'quarter' ? 13 : 12;
    const bucketDays = period === 'quarter' ? 7 : period === 'year' ? 30 : 1;
    const dailyActivity = Array.from({ length: bucketCount }, (_, index) => {
      const end = new Date();
      end.setHours(0, 0, 0, 0);
      end.setDate(end.getDate() - (bucketCount - 1 - index) * bucketDays);
      const count = activityEvents.filter((event) => {
        const eventTime = event.createdAt.getTime();
        const start = new Date(end);
        start.setDate(start.getDate() - bucketDays + 1);
        return eventTime >= start.getTime() && eventTime < new Date(end.getTime() + 24 * 60 * 60 * 1000).getTime();
      }).length;
      return { date: end.toISOString().slice(0, 10), count };
    });

    const activeDays = new Set(
      weeklyProgress.map(({ createdAt }) => createdAt.toISOString().slice(0, 10)),
    );
    const averageQuizScore = quizAttempts.length
      ? Math.round(
          quizAttempts.reduce((total, attempt) => total + attempt.scorePercent, 0) /
            quizAttempts.length,
        )
      : 0;

    return {
      role: UserRole.STUDENT,
      period,
      periodLabel: this.periodLabel(period),
      enrolledCourses: enrollments.length,
      completedLessons,
      totalLessons,
      completionPercent: totalLessons
        ? Math.round((completedLessons / totalLessons) * 100)
        : 0,
      learningMinutes: Math.round(watchedSeconds / 60),
      lessonProgressEventsThisWeek: weeklyProgress.length,
      activeDaysThisWeek: activeDays.size,
      dailyActivity,
      courseProgress,
      quizAttempts: quizAttempts.length,
      passedQuizAttempts: quizAttempts.filter(({ passed }) => passed).length,
      averageQuizScore,
      certificates: certificates.map(({ id, scorePercent, issuedAt, course }) => ({
        id,
        scorePercent,
        issuedAt,
        courseTitle: course.title,
      })),
    };
  }

  private async instructorStatistics(
    instructorId: string,
    sortBy: string,
    order: 'asc' | 'desc',
    period = 'month',
  ) {
    const courses = await this.prisma.course.findMany({
      where: { instructorId, deletedAt: null },
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        _count: { select: { enrollments: true, reviews: true } },
      },
    });
    const courseIds = courses.map(({ id }) => id);
    if (!courseIds.length) {
      return {
        role: UserRole.INSTRUCTOR,
        period,
        periodLabel: this.periodLabel(period),
        totalRevenue: 0,
        courses: [],
        recentReviews: [],
        activityWindowDays: periodDays[period],
      };
    }
    const activitySince = new Date(Date.now() - periodDays[period] * 24 * 60 * 60 * 1000);
    const [activityGroups, revenueGroups, reviews] = await Promise.all([
      this.prisma.activityEvent.groupBy({
        by: ['courseId'],
        where: {
          courseId: { in: courseIds },
          type: ActivityType.LESSON_PROGRESS,
          createdAt: { gte: activitySince },
        },
        _count: { _all: true },
      }),
      this.prisma.payment.groupBy({
        by: ['courseId'],
        where: { courseId: { in: courseIds }, status: PaymentStatus.PAID, paidAt: { gte: activitySince } },
        _sum: { amount: true },
      }),
      this.prisma.courseReview.findMany({
        where: { courseId: { in: courseIds }, createdAt: { gte: activitySince } },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          user: { select: { name: true } },
          course: { select: { id: true, title: true, slug: true } },
        },
      }),
    ]);
    const activityByCourse = new Map(
      activityGroups.map(({ courseId, _count }) => [courseId, _count._all]),
    );
    const revenueByCourse = new Map(
      revenueGroups.map(({ courseId, _sum }) => [courseId, _sum.amount?.toNumber() ?? 0]),
    );
    const courseStats = courses.map((course) => ({
      ...course,
      activity: activityByCourse.get(course.id) ?? 0,
      revenue: revenueByCourse.get(course.id) ?? 0,
      reviews: course._count.reviews,
      enrollments: course._count.enrollments,
    }));
    courseStats.sort((left, right) => {
      const metricValue = (course: (typeof courseStats)[number]) => {
        if (sortBy === 'activity') return course.activity;
        if (sortBy === 'reviews') return course.reviews;
        if (sortBy === 'enrollments') return course.enrollments;
        return course.revenue;
      };
      const difference = metricValue(left) - metricValue(right);
      return (order === 'asc' ? difference : -difference) || left.title.localeCompare(right.title);
    });
    return {
      role: UserRole.INSTRUCTOR,
      period,
      periodLabel: this.periodLabel(period),
      totalRevenue: courseStats.reduce((total, course) => total + course.revenue, 0),
      activityWindowDays: periodDays[period],
      courses: courseStats,
      recentReviews: reviews,
    };
  }
}
