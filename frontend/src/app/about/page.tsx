"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, BookOpenCheck, Heart, Target, Users } from "lucide-react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";
type PublicSummary = { learners: number; courses: number; enrollments: number };
const formatNumber = (value: number) => new Intl.NumberFormat("vi-VN").format(value);

export default function AboutPage() {
  const [summary, setSummary] = useState<PublicSummary | null>(null);
  const [summaryError, setSummaryError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`${apiUrl}/statistics/public`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Không thể tải số liệu cộng đồng.");
        if (
          typeof result.learners !== "number" ||
          typeof result.courses !== "number" ||
          typeof result.enrollments !== "number"
        ) {
          throw new Error("Số liệu cộng đồng không đúng định dạng.");
        }
        if (active) setSummary(result as PublicSummary);
      })
      .catch((error: unknown) => {
        if (active) setSummaryError(error instanceof Error ? error.message : "Không thể tải số liệu cộng đồng.");
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="about-page">
      <Link className="detail-breadcrumb" href="/"><ArrowLeft size={15} /> Về trang chủ</Link>
      <section className="about-hero">
        <p className="eyebrow"><BookOpenCheck size={15} /> VỀ HỌC MỞ</p>
        <h1>Kiến thức hữu ích nên mở ra cơ hội cho tất cả mọi người.</h1>
        <p>
          Học Mở là nền tảng học trực tuyến kết nối người học với giảng viên thực hành.
          Chúng tôi giúp mỗi người tìm đúng kỹ năng, học qua nội dung có cấu trúc và
          từng bước tiến gần mục tiêu nghề nghiệp của mình.
        </p>
        <div className="about-hero-actions">
          <Link className="about-link" href="/#catalog">Khám phá khóa học <ArrowUpRight size={17} /></Link>
          <Link className="about-secondary-link" href="/#certifications">Tìm lộ trình chứng chỉ</Link>
        </div>
      </section>

      <section className="about-impact" aria-labelledby="about-impact-heading">
        <div className="about-section-heading">
          <p className="eyebrow">CỘNG ĐỒNG HỌC TẬP</p>
          <h2 id="about-impact-heading">Học cùng nhau, tiến xa hơn.</h2>
          <p>Số liệu được cập nhật trực tiếp từ nền tảng.</p>
        </div>
        {summary ? (
          <div className="about-impact-grid">
            <article><Users /><span>Người học</span><strong>{formatNumber(summary.learners)}</strong><small>Tài khoản học viên</small></article>
            <article><BookOpenCheck /><span>Khóa học</span><strong>{formatNumber(summary.courses)}</strong><small>Đang được xuất bản</small></article>
            <article><Target /><span>Lượt đăng ký học</span><strong>{formatNumber(summary.enrollments)}</strong><small>Trên toàn nền tảng</small></article>
          </div>
        ) : summaryError ? (
          <p className="about-impact-error" role="status">Chưa thể tải số liệu cộng đồng. {summaryError}</p>
        ) : (
          <p className="about-impact-loading" role="status">Đang tải số liệu cộng đồng…</p>
        )}
      </section>

      <section className="about-values" aria-label="Mục tiêu và cách học của Học Mở">
        <article><Target /><p className="about-value-kicker">MỤC ĐÍCH</p><h2>Biến mục tiêu thành lộ trình rõ ràng</h2><p>Giúp người học xác định kỹ năng cần có, chọn khóa học phù hợp và chủ động theo dõi tiến độ.</p></article>
        <article><BookOpenCheck /><p className="about-value-kicker">CÁCH HỌC</p><h2>Thực hành qua từng bài học</h2><p>Nội dung chia theo bài, có video, tài liệu và bài kiểm tra để củng cố kiến thức ngay trong quá trình học.</p></article>
        <article><Heart /><p className="about-value-kicker">CƠ HỘI</p><h2>Học theo nhu cầu của bạn</h2><p>Từ kỹ năng nghề nghiệp đến ôn tập chứng chỉ, bạn có thể học theo nhịp riêng và quay lại nội dung bất cứ lúc nào.</p></article>
      </section>

      <section className="about-cta">
        <div><p className="eyebrow">BƯỚC ĐẦU TIÊN</p><h2>Mục tiêu tiếp theo của bạn bắt đầu từ đâu?</h2></div>
        <Link href="/#catalog">Tìm khóa học phù hợp <ArrowUpRight size={17} /></Link>
      </section>
    </main>
  );
}
