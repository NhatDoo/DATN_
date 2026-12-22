import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { MediaService } from '../media/media.service.js';
import { LearningService } from './learning.service.js';

function makeService(prisma: object) {
  return new LearningService(
    prisma as PrismaService,
    {} as MediaService,
  );
}

describe('LearningService progress requirements', () => {
  it('does not complete a lesson before 80% of its video was watched', async () => {
    const upsert = vi.fn().mockImplementation(({ create }) => Promise.resolve(create));
    const prisma = {
      courseLesson: {
        findUnique: vi.fn().mockResolvedValue({
          durationSec: 100,
          section: { courseId: 'course-id' },
        }),
      },
      enrollment: { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-id' }) },
      learningProgress: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert,
      },
      activityEvent: { create: vi.fn().mockResolvedValue({}) },
    };

    await makeService(prisma).updateProgress('student-id', 'lesson-id', {
      positionSec: 99,
      watchedSeconds: 79,
    });

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ watchedSeconds: 79, completedAt: null }),
      }),
    );
  });

  it('completes a lesson at exactly 80% watched time', async () => {
    const completedAt = new Date();
    const upsert = vi.fn().mockResolvedValue({
      watchedSeconds: 80,
      completedAt,
    });
    const prisma = {
      courseLesson: {
        findUnique: vi.fn().mockResolvedValue({
          durationSec: 100,
          section: { courseId: 'course-id' },
        }),
        count: vi.fn().mockResolvedValue(5),
      },
      enrollment: { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-id' }) },
      learningProgress: {
        findUnique: vi.fn().mockResolvedValue({ watchedSeconds: 79, completedAt: null }),
        upsert,
        count: vi.fn().mockResolvedValue(1),
      },
      activityEvent: {
        create: vi.fn().mockResolvedValue({}),
        findFirst: vi.fn().mockResolvedValue(null),
      },
      courseQuiz: { findMany: vi.fn().mockResolvedValue([]) },
    };

    await makeService(prisma).updateProgress('student-id', 'lesson-id', {
      positionSec: 80,
      watchedSeconds: 1,
    });

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({ watchedSeconds: 80, completedAt: expect.any(Date) }),
      }),
    );
  });

  it('blocks quiz attempts until at least 80% of lessons are complete', async () => {
    const createAttempt = vi.fn();
    const prisma = {
      courseQuiz: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'quiz-id',
          isPublished: true,
          courseId: 'course-id',
          questions: [{ correctOption: 0, options: ['A', 'B'] }],
        }),
      },
      enrollment: { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-id' }) },
      courseLesson: { count: vi.fn().mockResolvedValue(5) },
      learningProgress: { count: vi.fn().mockResolvedValue(3) },
      quizAttempt: { create: createAttempt },
    };

    await expect(
      makeService(prisma).submitQuiz('student-id', 'quiz-id', [0]),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(createAttempt).not.toHaveBeenCalled();
  });

  it('passes at exactly 80% correct and issues a certificate once requirements are met', async () => {
    const certificate = {
      id: 'certificate-id',
      scorePercent: 80,
      issuedAt: new Date('2026-11-18T12:00:00.000Z'),
    };
    const prisma = {
      courseQuiz: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'quiz-id',
          isPublished: true,
          courseId: 'course-id',
          questions: [
            { correctOption: 0, options: ['A', 'B'] },
            { correctOption: 0, options: ['A', 'B'] },
            { correctOption: 0, options: ['A', 'B'] },
            { correctOption: 0, options: ['A', 'B'] },
            { correctOption: 0, options: ['A', 'B'] },
          ],
        }),
        findMany: vi.fn().mockResolvedValue([{ id: 'quiz-id' }]),
      },
      enrollment: { findUnique: vi.fn().mockResolvedValue({ id: 'enrollment-id' }) },
      courseLesson: { count: vi.fn().mockResolvedValue(5) },
      learningProgress: { count: vi.fn().mockResolvedValue(4) },
      quizAttempt: {
        create: vi.fn().mockResolvedValue({
          id: 'attempt-id',
          correctAnswers: 4,
          totalQuestions: 5,
          scorePercent: 80,
          passed: true,
        }),
        findMany: vi.fn().mockResolvedValue([{ quizId: 'quiz-id', scorePercent: 80 }]),
      },
      certificate: {
        upsert: vi.fn().mockResolvedValue(certificate),
      },
    };

    const result = await makeService(prisma).submitQuiz(
      'student-id',
      'quiz-id',
      [0, 0, 0, 0, 1],
    );

    expect(result.passed).toBe(true);
    expect(result.scorePercent).toBe(80);
    expect(result.certificate).toEqual(certificate);
  });

  it('does not allow a learner to submit an unpublished quiz', async () => {
    const createAttempt = vi.fn();
    const prisma = {
      courseQuiz: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'quiz-id',
          isPublished: false,
          courseId: 'course-id',
          questions: [{ correctOption: 0, options: ['A', 'B'] }],
        }),
      },
      quizAttempt: { create: createAttempt },
    };

    await expect(
      makeService(prisma).submitQuiz('student-id', 'quiz-id', [0]),
    ).rejects.toThrow('Published quiz not found');
    expect(createAttempt).not.toHaveBeenCalled();
  });
});
