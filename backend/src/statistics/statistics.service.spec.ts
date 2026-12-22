import { UserRole } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { StatisticsService } from './statistics.service.js';

describe('StatisticsService', () => {
  it('returns aggregate public learner, published course, and enrollment counts', async () => {
    const userCount = vi.fn().mockResolvedValue(24);
    const courseCount = vi.fn().mockResolvedValue(8);
    const enrollmentCount = vi.fn().mockResolvedValue(41);
    const service = new StatisticsService({
      user: { count: userCount },
      course: { count: courseCount },
      enrollment: { count: enrollmentCount },
    } as unknown as PrismaService);

    await expect(service.publicSummary()).resolves.toEqual({
      learners: 24,
      courses: 8,
      enrollments: 41,
    });
    expect(userCount).toHaveBeenCalledWith({ where: { role: UserRole.STUDENT } });
    expect(courseCount).toHaveBeenCalledWith({
      where: { status: 'PUBLISHED', deletedAt: null },
    });
  });

  it('counts admin users, active courses, and recently active accounts', async () => {
    const userCount = vi.fn().mockResolvedValueOnce(12).mockResolvedValueOnce(3);
    const courseCount = vi.fn().mockResolvedValue(5);
    const service = new StatisticsService({
      user: { count: userCount },
      course: { count: courseCount },
    } as unknown as PrismaService);

    await expect(service.forUser({ id: 'admin-id', role: UserRole.ADMIN })).resolves.toEqual({
      role: UserRole.ADMIN,
      users: 12,
      courses: 5,
      onlineUsers: 3,
      onlineWindowMinutes: 5,
    });
    expect(courseCount).toHaveBeenCalledWith({ where: { deletedAt: null } });
  });

  it('returns detailed student learning totals and course progress', async () => {
    const service = new StatisticsService({
      enrollment: {
        findMany: vi.fn().mockResolvedValue([
          {
            course: {
              id: 'course-a',
              title: 'Khóa A',
              sections: [{ lessons: [{ id: 'lesson-a' }, { id: 'lesson-b' }] }],
            },
          },
        ]),
      },
      learningProgress: {
        findMany: vi.fn().mockResolvedValue([
          { lessonId: 'lesson-a', watchedSeconds: 1800, completedAt: new Date(), lesson: { section: { courseId: 'course-a' } } },
        ]),
      },
      activityEvent: {
        findMany: vi.fn()
          .mockResolvedValueOnce([{ createdAt: new Date() }])
          .mockResolvedValueOnce([{ createdAt: new Date() }, { createdAt: new Date() }]),
      },
      quizAttempt: {
        findMany: vi.fn().mockResolvedValue([
          { scorePercent: 80, passed: true },
          { scorePercent: 60, passed: false },
        ]),
      },
      certificate: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'cert-a', scorePercent: 80, issuedAt: new Date(), course: { title: 'Khóa A' } },
        ]),
      },
    } as unknown as PrismaService);

    await expect(service.forUser({ id: 'student-id', role: UserRole.STUDENT })).resolves.toMatchObject({
      role: UserRole.STUDENT,
      enrolledCourses: 1,
      completedLessons: 1,
      totalLessons: 2,
      completionPercent: 50,
      learningMinutes: 30,
      lessonProgressEventsThisWeek: 1,
      activeDaysThisWeek: 1,
      quizAttempts: 2,
      passedQuizAttempts: 1,
      averageQuizScore: 70,
      courseProgress: [{ id: 'course-a', title: 'Khóa A', progressPercent: 50 }],
      certificates: [{ id: 'cert-a', scorePercent: 80, courseTitle: 'Khóa A' }],
    });
  });

  it('sorts instructor course activity and sums only paid revenue', async () => {
    const courseFindMany = vi.fn().mockResolvedValue([
      { id: 'course-a', title: 'A', slug: 'a', status: 'PUBLISHED', _count: { enrollments: 2, reviews: 1 } },
      { id: 'course-b', title: 'B', slug: 'b', status: 'DRAFT', _count: { enrollments: 4, reviews: 3 } },
    ]);
    const activityGroupBy = vi.fn().mockResolvedValue([
      { courseId: 'course-a', _count: { _all: 2 } },
      { courseId: 'course-b', _count: { _all: 5 } },
    ]);
    const paymentGroupBy = vi.fn().mockResolvedValue([
      { courseId: 'course-a', _sum: { amount: { toNumber: () => 100 } } },
      { courseId: 'course-b', _sum: { amount: { toNumber: () => 25 } } },
    ]);
    const service = new StatisticsService({
      course: { findMany: courseFindMany },
      activityEvent: { groupBy: activityGroupBy },
      payment: { groupBy: paymentGroupBy },
      courseReview: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService);

    const result = await service.forUser(
      { id: 'instructor-id', role: UserRole.INSTRUCTOR },
      'activity',
      'asc',
    );

    expect(result).toMatchObject({
      role: UserRole.INSTRUCTOR,
      totalRevenue: 125,
      courses: [{ id: 'course-a', activity: 2 }, { id: 'course-b', activity: 5 }],
    });
    expect(paymentGroupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { courseId: { in: ['course-a', 'course-b'] }, status: 'PAID' },
      }),
    );
  });
});
