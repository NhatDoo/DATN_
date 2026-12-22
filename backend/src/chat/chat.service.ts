import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

const stopWords = new Set(['các', 'cho', 'học', 'khóa', 'là', 'mình', 'muốn', 'về', 'với']);

@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService) {}

  async chat(message: string) {
    const apiKey = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_CHAT_MODEL;
    if (!apiKey || !model) {
      throw new ServiceUnavailableException('Chưa cấu hình GEMINI_API_KEY hoặc GEMINI_CHAT_MODEL.');
    }

    const courses = await this.prisma.course.findMany({
      where: { status: 'PUBLISHED', deletedAt: null },
      select: {
        id: true,
        title: true,
        description: true,
        category: true,
        level: true,
        tags: true,
        price: true,
        _count: { select: { enrollments: true } },
      },
      take: 100,
    });

    const terms = this.normalize(message).split(' ').filter((term) => term.length >= 2 && !stopWords.has(term));
    const ranked = courses
      .map((course) => {
        const searchable = this.normalize([course.title, course.description, course.category, course.level, ...course.tags].join(' '));
        const score = terms.reduce((total, term) => total + (searchable.includes(term) ? 1 : 0), 0);
        return { course, score };
      })
      .sort((a, b) => b.score - a.score || a.course.title.localeCompare(b.course.title, 'vi'));

    const retrieved = ranked.filter((item) => item.score > 0).slice(0, 8);
    const contextCourses = (retrieved.length > 0 ? retrieved : ranked.slice(0, 8)).map(({ course }) => course);
    const context = contextCourses
      .map((course) => `ID: ${course.id}\nTiêu đề: ${course.title}\nDanh mục: ${course.category}\nCấp độ: ${course.level}\nGiá: ${course.price}\nSố người học: ${course._count.enrollments}\nMô tả: ${course.description.slice(0, 500)}\nTags: ${course.tags.join(', ')}`)
      .join('\n\n');

    const prompt = `Bạn là tư vấn viên khóa học bằng tiếng Việt. Chỉ sử dụng thông tin trong NGỮ CẢNH bên dưới. Nếu không có khóa học phù hợp, nói rõ và không tự bịa khóa học. Khi người dùng hỏi về số người học hoặc độ phổ biến, hãy dùng chính trường "Số người học" trong ngữ cảnh. Trả lời ngắn gọn, hữu ích và JSON thuần theo schema: {"answer":"...","courseIds":["..."]}. courseIds chỉ được lấy từ ID trong ngữ cảnh và tối đa 6 ID.\n\nNGỮ CẢNH:\n${context || 'Không có khóa học.'}\n\nCâu hỏi người dùng:\n${message}`;

    let response: Response;
    try {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 700, responseMimeType: 'application/json' },
        }),
      });
    } catch {
      throw new BadGatewayException('Không thể kết nối tới Gemini.');
    }

    const result = await response.json() as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      error?: { message?: string };
    };
    if (!response.ok) {
      throw new BadGatewayException(result.error?.message || 'Gemini từ chối yêu cầu.');
    }

    const text = result.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim();
    if (!text) throw new BadGatewayException('Gemini không trả về nội dung.');

    let parsed: { answer?: unknown; courseIds?: unknown } | undefined;
    try {
      parsed = JSON.parse(text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')) as { answer?: unknown; courseIds?: unknown };
    } catch {
      parsed = undefined;
    }

    const allowedIds = new Set(contextCourses.map((course) => course.id));
    const ids = Array.isArray(parsed?.courseIds)
      ? parsed.courseIds.filter((id): id is string => typeof id === 'string' && allowedIds.has(id)).slice(0, 6)
      : [];
    const selected = ids.length > 0
      ? ids.map((id) => contextCourses.find((course) => course.id === id)!)
      : contextCourses.slice(0, 3);

    return {
      answer: typeof parsed?.answer === 'string' ? parsed.answer : text,
      courses: selected.map((course) => ({
        id: course.id,
        title: course.title,
        category: course.category,
        level: course.level,
        price: Number(course.price),
      })),
    };
  }

  private normalize(value: string) {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
