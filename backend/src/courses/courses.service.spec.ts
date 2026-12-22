import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { MediaService } from '../media/media.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import { CoursesService } from './courses.service.js';

function makePaymentsService() {
  return {
    refundCoursePurchases: vi.fn().mockResolvedValue([]),
  } as unknown as PaymentsService;
}

describe('CoursesService recommendations', () => {
  it('gives more weight to search terms the user repeats', async () => {
    const candidates = [
      {
        id: 'matching-course',
        title: 'Python for beginners',
        description: '',
        category: 'programming',
        tags: [],
        instructorId: 'python-instructor',
        instructor: { id: 'python-instructor', name: 'Python Instructor' },
        _count: { enrollments: 0 },
      },
      {
        id: 'other-course',
        title: 'Photography basics',
        description: '',
        category: 'photography',
        tags: [],
        instructorId: 'photo-instructor',
        instructor: { id: 'photo-instructor', name: 'Photo Instructor' },
        _count: { enrollments: 0 },
      },
    ];
    const findManyCourse = vi.fn().mockResolvedValue(candidates);
    const prisma = {
      enrollment: { findMany: vi.fn().mockResolvedValue([]) },
      activityEvent: {
        findMany: vi.fn().mockResolvedValue([
          { courseId: null, searchQuery: 'python', type: 'COURSE_SEARCH' },
          { courseId: null, searchQuery: 'python', type: 'COURSE_SEARCH' },
        ]),
        groupBy: vi.fn().mockResolvedValue([]),
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      course: { findMany: findManyCourse },
      courseReview: { groupBy: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;
    const service = new CoursesService(
      prisma,
      { resolvePublicImageUrls: vi.fn().mockResolvedValue(new Map()) } as unknown as MediaService,
      makePaymentsService(),
    );

    const result = await service.recommendations('student-id', 1);

    expect(result.items.map(({ id }) => id)).toEqual(['matching-course']);
  });

  it('ranks related content using behavior, search, popularity, and quality while excluding enrollments', async () => {
    const candidates = [
      {
        id: 'popular-course',
        title: 'Photography basics',
        description: '',
        category: 'photo',
        tags: [],
        instructorId: 'other-instructor',
        instructor: { id: 'other-instructor', name: 'Popular Instructor' },
        _count: { enrollments: 1 },
      },
      {
        id: 'related-course',
        title: 'Introduction to design',
        description: '',
        category: 'design',
        tags: ['UI'],
        instructorId: 'recent-instructor',
        instructor: { id: 'recent-instructor', name: 'Recent Instructor' },
        _count: { enrollments: 0 },
      },
      {
        id: 'search-course',
        title: 'Python for beginners',
        description: 'Analyze real-world data',
        category: 'data',
        tags: [],
        instructorId: 'python-instructor',
        instructor: { id: 'python-instructor', name: 'Python Instructor' },
        _count: { enrollments: 0 },
      },
    ];
    const findManyActivity = vi.fn(() =>
      Promise.resolve(
        [{ courseId: 'viewed-course', searchQuery: 'python data', type: 'COURSE_SEARCH' }],
      ),
    );
    const findManyCourse = vi.fn(({ select }: { select?: { id?: boolean } }) =>
      Promise.resolve(
        select?.id
          ? [{ id: 'viewed-course', category: 'design', tags: ['UI'], instructorId: 'recent-instructor' }]
          : candidates,
      ),
    );
    const prisma = {
      enrollment: {
        findMany: vi.fn().mockResolvedValue([
          {
            courseId: 'owned-course',
            course: { category: 'design', tags: ['UI'], instructorId: 'recent-instructor' },
          },
        ]),
      },
      activityEvent: {
        findMany: findManyActivity,
        groupBy: vi.fn().mockResolvedValue([{ courseId: 'popular-course', _count: { _all: 2 } }]),
        createMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
      course: { findMany: findManyCourse },
      courseReview: {
        groupBy: vi.fn().mockResolvedValue([
          { courseId: 'popular-course', _avg: { rating: 5 }, _count: { _all: 3 } },
        ]),
      },
    } as unknown as PrismaService;
    const mediaService = { resolvePublicImageUrls: vi.fn().mockResolvedValue(new Map()) } as unknown as MediaService;
    const service = new CoursesService(prisma, mediaService, makePaymentsService());

    const result = await service.recommendations('student-id', 2);

    expect(result.items.map(({ id }) => id)).toEqual(['related-course', 'search-course']);
    expect(findManyCourse).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { notIn: ['owned-course'] },
        }),
      }),
    );
  });

  it('requires enrollment before creating or updating a course review', async () => {
    const upsert = vi.fn();
    const prisma = {
      course: {
        findFirst: vi.fn().mockResolvedValue({ id: 'course-id', instructorId: 'instructor-id' }),
      },
      enrollment: { findUnique: vi.fn().mockResolvedValue(null) },
      courseReview: { upsert },
    } as unknown as PrismaService;
    const service = new CoursesService(
      prisma,
      { resolvePublicImageUrls: vi.fn().mockResolvedValue(new Map()) } as unknown as MediaService,
      makePaymentsService(),
    );

    await expect(
      service.review(
        'course-id',
        { rating: 5, comment: 'Rất hữu ích' },
        { id: 'student-id', role: UserRole.STUDENT },
      ),
    ).rejects.toThrow('Enroll in the course before reviewing it');
    expect(upsert).not.toHaveBeenCalled();
  });

  it('only counts a recommendation click after that user saw the recommendation', async () => {
    const create = vi.fn();
    const prisma = {
      course: { findFirst: vi.fn().mockResolvedValue({ id: 'course-id' }) },
      activityEvent: { findFirst: vi.fn().mockResolvedValue(null), create },
    } as unknown as PrismaService;
    const service = new CoursesService(
      prisma,
      { resolvePublicImageUrls: vi.fn().mockResolvedValue(new Map()) } as unknown as MediaService,
      makePaymentsService(),
    );

    await expect(service.trackRecommendationClick('student-id', 'course-id')).rejects.toThrow(
      'Course was not recently recommended to this user',
    );
    expect(create).not.toHaveBeenCalled();
  });
});

describe('CoursesService course management', () => {
  const mediaService = {
    resolvePublicImageUrls: vi.fn().mockResolvedValue(new Map()),
  } as unknown as MediaService;

  it('returns sections and lesson details for the instructor dashboard', async () => {
    const sections = [{
      id: 'section-id',
      title: 'Chương 1',
      lessons: [{
        id: 'lesson-id',
        title: 'Bài 1',
        description: 'Nội dung bài học',
        durationSec: 120,
        videoUrl: 'asset://playlist-id',
        position: 0,
      }],
    }];
    const prisma = {
      course: {
        findMany: vi.fn().mockResolvedValue([{
          id: 'course-id',
          thumbnail: null,
          _count: { sections: 1 },
          sections,
        }]),
      },
    } as unknown as PrismaService;
    const service = new CoursesService(prisma, mediaService, makePaymentsService());

    const courses = await service.listMine({ id: 'instructor-id', role: UserRole.INSTRUCTOR });

    expect(courses[0].sections).toEqual(sections);
    expect(courses[0]._count.lessons).toBe(1);
  });

  it('normalizes certification names when creating a course', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'course-id' });
    const prisma = { course: { create } } as unknown as PrismaService;
    const service = new CoursesService(prisma, mediaService, makePaymentsService());

    await service.create(
      {
        title: 'Cloud basics',
        description: 'A practical introduction to cloud certification preparation.',
        certifications: [' AWS Certified Cloud Practitioner ', 'aws certified cloud practitioner', 'AZ-900'],
      },
      'instructor-id',
    );

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          certifications: ['AWS Certified Cloud Practitioner', 'AZ-900'],
        }),
      }),
    );
  });

  it('normalizes certification names when updating a course', async () => {
    const update = vi.fn().mockResolvedValue({ id: 'course-id' });
    const prisma = {
      course: {
        findUnique: vi.fn().mockResolvedValue({ instructorId: 'instructor-id', deletedAt: null }),
        update,
      },
    } as unknown as PrismaService;
    const service = new CoursesService(prisma, mediaService, makePaymentsService());

    await service.update(
      'course-id',
      { certifications: [' AZ-900 ', 'az-900'] },
      { id: 'instructor-id', role: UserRole.INSTRUCTOR },
    );

    expect(update).toHaveBeenCalledWith({
      where: { id: 'course-id' },
      data: { certifications: ['AZ-900'] },
    });
  });

  it('updates quiz questions transactionally after checking ownership', async () => {
    const questionDeleteMany = vi.fn().mockResolvedValue({ count: 2 });
    const quizUpdate = vi.fn().mockResolvedValue({ id: 'quiz-id', title: 'Updated quiz' });
    const transaction = {
      courseQuizQuestion: { deleteMany: questionDeleteMany },
      courseQuiz: { update: quizUpdate },
    };
    const prisma = {
      courseQuiz: { findUnique: vi.fn().mockResolvedValue({ courseId: 'course-id' }) },
      course: {
        findUnique: vi.fn().mockResolvedValue({ instructorId: 'instructor-id', deletedAt: null }),
      },
      $transaction: vi.fn((callback) => callback(transaction)),
    } as unknown as PrismaService;
    const service = new CoursesService(prisma, mediaService, makePaymentsService());

    await service.updateQuiz(
      'quiz-id',
      {
        title: 'Updated quiz',
        description: 'Updated description',
        questions: [{ prompt: 'Question?', options: ['A', 'B'], correctOption: 1 }],
      },
      { id: 'instructor-id', role: UserRole.INSTRUCTOR },
    );

    expect(questionDeleteMany).toHaveBeenCalledWith({ where: { quizId: 'quiz-id' } });
    expect(quizUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'quiz-id' },
        data: expect.objectContaining({
          title: 'Updated quiz',
          questions: {
            create: [{ prompt: 'Question?', options: ['A', 'B'], correctOption: 1, position: 0 }],
          },
        }),
      }),
    );
  });

  it('soft-deletes the course, refunds paid purchases, and removes free enrollments', async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const progressDelete = vi.fn().mockResolvedValue({ count: 2 });
    const enrollmentDelete = vi.fn().mockResolvedValue({ count: 1 });
    const paymentFindMany = vi.fn().mockResolvedValue([{ userId: 'paid-student' }]);
    const enrollmentFindMany = vi.fn().mockResolvedValue([{ id: 'free-enrollment', userId: 'student-id' }]);
    const prisma = {
      course: {
        findUnique: vi.fn().mockResolvedValue({ instructorId: 'instructor-id', deletedAt: null }),
        updateMany,
      },
      enrollment: { findMany: enrollmentFindMany },
      payment: { findMany: paymentFindMany },
      $transaction: vi.fn((callback) =>
        callback({
          learningProgress: { deleteMany: progressDelete },
          enrollment: { deleteMany: enrollmentDelete },
        }),
      ),
    } as unknown as PrismaService;
    const refundCoursePurchases = vi.fn().mockResolvedValue([]);
    const paymentsService = { refundCoursePurchases } as unknown as PaymentsService;
    const service = new CoursesService(prisma, mediaService, paymentsService);

    await expect(
      service.remove('course-id', { id: 'instructor-id', role: UserRole.INSTRUCTOR }, '127.0.0.1'),
    ).resolves.toEqual({ deleted: true, refunds: [], removedFreeEnrollments: 1 });

    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'course-id', deletedAt: null },
        data: expect.objectContaining({ deletedAt: expect.any(Date) }),
      }),
    );
    expect(refundCoursePurchases).toHaveBeenCalledWith('course-id', '127.0.0.1');
    expect(enrollmentFindMany).toHaveBeenCalledWith({
      where: {
        courseId: 'course-id',
        paymentId: null,
        userId: { notIn: ['paid-student'] },
      },
      select: { id: true, userId: true },
    });
    expect(progressDelete).toHaveBeenCalledOnce();
    expect(enrollmentDelete).toHaveBeenCalledWith({ where: { id: { in: ['free-enrollment'] } } });
  });

  it('rejects quiz answers that do not point to an available option', async () => {
    const courseQuiz = { create: vi.fn() };
    const prisma = {
      course: { findUnique: vi.fn().mockResolvedValue({ instructorId: 'instructor-id' }) },
      courseQuiz,
    } as unknown as PrismaService;
    const service = new CoursesService(prisma, mediaService, makePaymentsService());

    await expect(
      service.createQuiz(
        'course-id',
        {
          title: 'Kiểm tra',
          questions: [{ prompt: 'Câu hỏi?', options: ['A', 'B'], correctOption: 2 }],
        },
        { id: 'instructor-id', role: UserRole.INSTRUCTOR },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(courseQuiz.create).not.toHaveBeenCalled();
  });

  it('creates a new section after the last existing position', async () => {
    const courseSection = {
      findFirst: vi.fn().mockResolvedValue({ position: 2 }),
      create: vi.fn().mockResolvedValue({ id: 'section-id' }),
    };
    const prisma = {
      course: { findUnique: vi.fn().mockResolvedValue({ instructorId: 'instructor-id' }) },
      courseSection,
    } as unknown as PrismaService;
    const service = new CoursesService(prisma, mediaService, makePaymentsService());

    await service.createSection(
      'course-id',
      { title: 'Nội dung khóa học' },
      { id: 'instructor-id', role: UserRole.INSTRUCTOR },
    );

    expect(courseSection.create).toHaveBeenCalledWith({
      data: { title: 'Nội dung khóa học', position: 3, courseId: 'course-id' },
    });
  });

  it('updates a lesson only after checking ownership of its course', async () => {
    const update = vi.fn().mockResolvedValue({ id: 'lesson-id', title: 'Bài đã sửa' });
    const prisma = {
      courseLesson: {
        findUnique: vi.fn().mockResolvedValue({ section: { courseId: 'course-id' } }),
        update,
      },
      course: { findUnique: vi.fn().mockResolvedValue({ instructorId: 'instructor-id', deletedAt: null }) },
    } as unknown as PrismaService;
    const service = new CoursesService(prisma, mediaService, makePaymentsService());

    await service.updateLesson(
      'lesson-id',
      { title: 'Bài đã sửa', description: null },
      { id: 'instructor-id', role: UserRole.INSTRUCTOR },
    );

    expect(update).toHaveBeenCalledWith({
      where: { id: 'lesson-id' },
      data: { title: 'Bài đã sửa', description: null },
    });
  });

  it('deletes a lesson only after checking ownership of its course', async () => {
    const remove = vi.fn().mockResolvedValue({ id: 'lesson-id' });
    const prisma = {
      courseLesson: {
        findUnique: vi.fn().mockResolvedValue({ section: { courseId: 'course-id' } }),
        delete: remove,
      },
      course: { findUnique: vi.fn().mockResolvedValue({ instructorId: 'instructor-id', deletedAt: null }) },
    } as unknown as PrismaService;
    const service = new CoursesService(prisma, mediaService, makePaymentsService());

    await expect(
      service.deleteLesson('lesson-id', { id: 'instructor-id', role: UserRole.INSTRUCTOR }),
    ).resolves.toEqual({ deleted: true });

    expect(remove).toHaveBeenCalledWith({ where: { id: 'lesson-id' } });
  });
});
