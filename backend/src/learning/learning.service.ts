import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActivityType, CourseStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { MediaService } from '../media/media.service.js';
import { trackRecommendationConversion } from '../courses/recommendation-attribution.js';
import { UpdateProgressDto } from './learning.dto.js';

@Injectable()
export class LearningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
  ) {}

  async enroll(userId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, status: CourseStatus.PUBLISHED },
      select: { id: true, price: true },
    });
    if (!course) throw new NotFoundException('Published course not found');
    if (course.price.toNumber() > 0) {
      throw new ForbiddenException('Paid courses must be purchased through VNPAY');
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const enrollment = await tx.enrollment.create({ data: { userId, courseId } });
        await trackRecommendationConversion(
          tx,
          userId,
          courseId,
          ActivityType.RECOMMENDATION_ENROLLMENT,
        );
        return enrollment;
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        throw new ConflictException('Already enrolled in this course');
      }
      throw error;
    }
  }

  async updateProgress(userId: string, lessonId: string, dto: UpdateProgressDto) {
    let lesson = await this.prisma.courseLesson.findUnique({
      where: { id: lessonId },
      select: { durationSec: true, section: { select: { courseId: true } } },
    });
    if (!lesson) throw new NotFoundException('Lesson not found');
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId: lesson.section.courseId } },
      select: { id: true },
    });
    if (!enrollment) throw new ConflictException('Enroll in the course before tracking progress');

    if (lesson.durationSec <= 0 && dto.durationSec) {
      lesson = await this.prisma.courseLesson.update({
        where: { id: lessonId },
        data: { durationSec: dto.durationSec },
        select: { durationSec: true, section: { select: { courseId: true } } },
      });
    }
    const previous = await this.prisma.learningProgress.findUnique({
      where: { userId_lessonId: { userId, lessonId } },
      select: { watchedSeconds: true, completedAt: true },
    });
    const durationSec = lesson.durationSec;
    const watchedSeconds = durationSec > 0
      ? Math.min(durationSec, (previous?.watchedSeconds ?? 0) + (dto.watchedSeconds ?? 0))
      : (previous?.watchedSeconds ?? 0) + (dto.watchedSeconds ?? 0);
    const completed = durationSec > 0 && watchedSeconds * 5 >= durationSec * 4;
    const newlyCompleted = completed && !previous?.completedAt;
    const progress = await this.prisma.learningProgress.upsert({
      where: { userId_lessonId: { userId, lessonId } },
      create: {
        userId,
        lessonId,
        positionSec: durationSec > 0 ? Math.min(dto.positionSec, durationSec) : dto.positionSec,
        watchedSeconds,
        completedAt: completed ? new Date() : null,
      },
      update: {
        positionSec: durationSec > 0 ? Math.min(dto.positionSec, durationSec) : dto.positionSec,
        watchedSeconds,
        ...(completed && !previous?.completedAt ? { completedAt: new Date() } : {}),
      },
    });
    await this.prisma.activityEvent.create({
      data: { userId, courseId: lesson.section.courseId, type: ActivityType.LESSON_PROGRESS },
    });
    if (newlyCompleted) {
      await trackRecommendationConversion(
        this.prisma,
        userId,
        lesson.section.courseId,
        ActivityType.RECOMMENDATION_COMPLETION,
      );
      await this.issueCertificateIfEligible(userId, lesson.section.courseId);
    }
    return progress;
  }

  async courseProgress(userId: string, courseId: string) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: { id: true },
    });
    if (!enrollment) throw new ForbiddenException('Enroll in the course to view learning progress');
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        title: true,
        sections: {
          orderBy: { position: 'asc' },
          select: {
            lessons: {
              orderBy: { position: 'asc' },
              select: {
                id: true,
                title: true,
                durationSec: true,
                progress: {
                  where: { userId },
                  select: { positionSec: true, watchedSeconds: true, completedAt: true },
                },
              },
            },
          },
        },
        quizzes: {
          where: { isPublished: true },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            title: true,
            description: true,
            lessonId: true,
            questions: {
              orderBy: { position: 'asc' },
              select: { id: true, prompt: true, options: true, position: true },
            },
          },
        },
      },
    });
    if (!course) throw new NotFoundException('Course not found');

    const lessons = course.sections.flatMap((section) => section.lessons);
    const completedLessons = lessons.filter((lesson) => lesson.progress[0]?.completedAt).length;
    const lessonPercent = lessons.length ? Math.floor((completedLessons / lessons.length) * 100) : 0;
    const quizzesUnlocked =
      lessons.length > 0 && completedLessons * 5 >= lessons.length * 4;
    const attempts = course.quizzes.length
      ? await this.prisma.quizAttempt.findMany({
          where: { userId, quizId: { in: course.quizzes.map(({ id }) => id) } },
          orderBy: { createdAt: 'desc' },
          select: { quizId: true, scorePercent: true, passed: true, createdAt: true },
        })
      : [];
    const bestAttemptByQuiz = new Map<string, (typeof attempts)[number]>();
    for (const attempt of attempts) {
      const current = bestAttemptByQuiz.get(attempt.quizId);
      if (!current || attempt.scorePercent > current.scorePercent) {
        bestAttemptByQuiz.set(attempt.quizId, attempt);
      }
    }
    const certificate = await this.prisma.certificate.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: { id: true, scorePercent: true, issuedAt: true },
    });

    return {
      courseId,
      courseTitle: course.title,
      progress: {
        completedLessons,
        totalLessons: lessons.length,
        percent: lessonPercent,
      },
      lessons: lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        durationSec: lesson.durationSec,
        watchedSeconds: lesson.progress[0]?.watchedSeconds ?? 0,
        completedAt: lesson.progress[0]?.completedAt ?? null,
        watchedPercent: lesson.durationSec
          ? Math.min(
              100,
              Math.floor(((lesson.progress[0]?.watchedSeconds ?? 0) / lesson.durationSec) * 100),
            )
          : 0,
      })),
      quizzesUnlocked,
      quizzes: course.quizzes.map((quiz) => {
        const lessonCompleted = quiz.lessonId
          ? lessons.some((lesson) => lesson.id === quiz.lessonId && lesson.progress[0]?.completedAt)
          : quizzesUnlocked;
        return {
        id: quiz.id,
        title: quiz.title,
        description: quiz.description,
        lessonId: quiz.lessonId,
        questions: lessonCompleted ? quiz.questions : [],
        questionCount: quiz.questions.length,
        attempt: bestAttemptByQuiz.get(quiz.id) ?? null,
        passed: attempts.some((attempt) => attempt.quizId === quiz.id && attempt.passed),
        };
      }),
      certificate,
    };
  }

  async submitQuiz(userId: string, quizId: string, answers: number[]) {
    const quiz = await this.prisma.courseQuiz.findUnique({
      where: { id: quizId },
      select: {
        id: true,
        isPublished: true,
        courseId: true,
        lessonId: true,
        questions: {
          orderBy: { position: 'asc' },
          select: { correctOption: true, options: true },
        },
      },
    });
    if (!quiz || !quiz.isPublished) throw new NotFoundException('Published quiz not found');
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId: quiz.courseId } },
      select: { id: true },
    });
    if (!enrollment) throw new ForbiddenException('Enroll in the course before taking a quiz');

    if (quiz.lessonId) {
      const lessonProgress = await this.prisma.learningProgress.findUnique({
        where: { userId_lessonId: { userId, lessonId: quiz.lessonId } },
        select: { completedAt: true },
      });
      if (!lessonProgress?.completedAt) {
        throw new ForbiddenException('Complete this lesson before taking its quiz');
      }
    } else {
      const [totalLessons, completedLessons] = await Promise.all([
        this.prisma.courseLesson.count({ where: { section: { courseId: quiz.courseId } } }),
        this.prisma.learningProgress.count({
          where: {
            userId,
            completedAt: { not: null },
            lesson: { section: { courseId: quiz.courseId } },
          },
        }),
      ]);
      if (totalLessons === 0 || completedLessons * 5 < totalLessons * 4) {
        throw new ForbiddenException('Complete at least 80% of course lessons before taking quizzes');
      }
    }
    if (answers.length !== quiz.questions.length) {
      throw new BadRequestException('Submit exactly one answer for every question');
    }
    if (answers.some((answer, index) => answer >= quiz.questions[index]!.options.length)) {
      throw new BadRequestException('An answer does not match an available option');
    }
    const correctAnswers = answers.reduce(
      (total, answer, index) => total + Number(answer === quiz.questions[index]!.correctOption),
      0,
    );
    const scorePercent = Math.round((correctAnswers / quiz.questions.length) * 100);
    const passed = correctAnswers * 5 >= quiz.questions.length * 4;
    const attempt = await this.prisma.quizAttempt.create({
      data: {
        userId,
        quizId,
        correctAnswers,
        totalQuestions: quiz.questions.length,
        scorePercent,
        passed,
      },
      select: { id: true, correctAnswers: true, totalQuestions: true, scorePercent: true, passed: true },
    });
    const certificate = passed
      ? await this.issueCertificateIfEligible(userId, quiz.courseId)
      : null;
    return { ...attempt, certificate };
  }

  private async issueCertificateIfEligible(userId: string, courseId: string) {
    const [totalLessons, completedLessons, quizzes] = await Promise.all([
      this.prisma.courseLesson.count({ where: { section: { courseId } } }),
      this.prisma.learningProgress.count({
        where: {
          userId,
          completedAt: { not: null },
          lesson: { section: { courseId } },
        },
      }),
      this.prisma.courseQuiz.findMany({
        where: { courseId, isPublished: true },
        select: { id: true },
      }),
    ]);
    if (
      totalLessons === 0 ||
      completedLessons * 5 < totalLessons * 4 ||
      quizzes.length === 0
    ) {
      return null;
    }
    const passedAttempts = await this.prisma.quizAttempt.findMany({
      where: {
        userId,
        passed: true,
        quizId: { in: quizzes.map(({ id }) => id) },
      },
      select: { quizId: true, scorePercent: true },
    });
    const bestScoreByQuiz = new Map<string, number>();
    for (const attempt of passedAttempts) {
      bestScoreByQuiz.set(
        attempt.quizId,
        Math.max(bestScoreByQuiz.get(attempt.quizId) ?? 0, attempt.scorePercent),
      );
    }
    if (quizzes.some(({ id }) => !bestScoreByQuiz.has(id))) return null;
    const scorePercent = Math.round(
      [...bestScoreByQuiz.values()].reduce((total, score) => total + score, 0) / quizzes.length,
    );
    return this.prisma.certificate.upsert({
      where: { userId_courseId: { userId, courseId } },
      create: { userId, courseId, scorePercent },
      update: {},
      select: { id: true, scorePercent: true, issuedAt: true },
    });
  }

  async myCourses(userId: string) {
    const enrollments = await this.prisma.enrollment.findMany({
      where: { userId },
      include: {
        course: {
          include: {
            instructor: { select: { id: true, name: true } },
            sections: {
              orderBy: { position: 'asc' },
              include: {
                lessons: {
                  orderBy: { position: 'asc' },
                  include: { progress: { where: { userId }, select: { completedAt: true } } },
                },
              },
            },
          },
        },
      },
      orderBy: { enrolledAt: 'desc' },
    });
    const result = enrollments.map(({ course, ...enrollment }) => {
      const sections = course.sections.map((section) => ({
        ...section,
        lessons: section.lessons.map(({ videoUrl, ...lesson }) => ({
          ...lesson,
          hasVideo: Boolean(videoUrl),
        })),
      }));
      const lessons = sections.flatMap((section) => section.lessons);
      const completedLessons = lessons.filter((lesson) => lesson.progress[0]?.completedAt).length;
      return {
        ...enrollment,
        course: { ...course, sections },
        progress: {
          completedLessons,
          totalLessons: lessons.length,
          percent: lessons.length ? Math.round((completedLessons / lessons.length) * 100) : 0,
        },
      };
    });
    const thumbnails = await this.mediaService.resolvePublicImageUrls(
      result.map(({ course }) => course.thumbnail),
    );
    return result.map((enrollment) => ({
      ...enrollment,
      course: {
        ...enrollment.course,
        thumbnail: enrollment.course.thumbnail
          ? thumbnails.get(enrollment.course.thumbnail) ?? enrollment.course.thumbnail
          : null,
      },
    }));
  }

  activity(userId: string, limit: number) {
    return this.prisma.activityEvent.findMany({
      where: { userId },
      include: { course: { select: { id: true, title: true, slug: true } } },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 100),
    });
  }
}