"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { ArrowDownUp, BarChart3, BookOpen, Clock3, Download, MessageSquare, Target, TrendingUp, Trophy, Users } from "lucide-react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";
const subscribeAuth = (callback: () => void) => {
  window.addEventListener("storage", callback);
  window.addEventListener("hocmo-auth-changed", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("hocmo-auth-changed", callback);
  };
};
const getTokenSnapshot = () => localStorage.getItem("hocmo_access_token");
const getServerTokenSnapshot = () => null;

type AdminStats = { role: "ADMIN"; period?: string; periodLabel?: string; users: number; courses: number; periodUsers?: number; periodCourses?: number; onlineUsers: number; onlineWindowMinutes: number };
type StudentStats = {
  role: "STUDENT";
  enrolledCourses: number;
  completedLessons: number;
  totalLessons: number;
  completionPercent: number;
  learningMinutes: number;
  lessonProgressEventsThisWeek: number;
  activeDaysThisWeek: number;
  dailyActivity: Array<{ date: string; count: number }>;
  courseProgress: Array<{ id: string; title: string; completedLessons: number; totalLessons: number; progressPercent: number }>;
  quizAttempts: number;
  passedQuizAttempts: number;
  averageQuizScore: number;
  certificates: Array<{ id: string; scorePercent: number; issuedAt: string; courseTitle: string }>;
};
type InstructorStats = {
  role: "INSTRUCTOR";
  totalRevenue: number;
  activityWindowDays: number;
  courses: Array<{ id: string; title: string; status: string; activity: number; revenue: number; reviews: number; enrollments: number }>;
  recentReviews: Array<{ id: string; rating: number; comment: string; course: { title: string }; user: { name: string } }>;
};
type Statistics = AdminStats | StudentStats | InstructorStats;

const formatNumber = (value: number) => new Intl.NumberFormat("vi-VN").format(value);
const formatCurrency = (value: number) => `${formatNumber(value)}đ`;

function CourseMetricChart({
  title,
  courses,
  metric,
  formatValue,
}: {
  title: string;
  courses: InstructorStats["courses"];
  metric: "enrollments" | "activity" | "revenue";
  formatValue: (value: number) => string;
}) {
  const rows = [...courses]
    .sort((left, right) => right[metric] - left[metric])
    .slice(0, 6);
  const maximum = Math.max(1, ...rows.map((course) => course[metric]));
  return (
    <article className="statistics-chart-card" aria-label={title}>
      <h3>{title}</h3>
      {rows.length ? (
        <ol className="statistics-chart-list">
          {rows.map((course) => (
            <li key={course.id}>
              <div className="statistics-chart-label">
                <span title={course.title}>{course.title}</span>
                <strong>{formatValue(course[metric])}</strong>
              </div>
              <div className="statistics-chart-track" aria-hidden="true">
                <span style={{ width: `${Math.max(course[metric] > 0 ? 5 : 0, (course[metric] / maximum) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ol>
      ) : <p className="statistics-notice">Chưa có dữ liệu để hiển thị.</p>}
    </article>
  );
}

function StudentActivityChart({ data }: { data: StudentStats["dailyActivity"] }) {
  const maximum = Math.max(1, ...data.map((item) => item.count));
  return (
    <article className="statistics-chart-card student-activity-chart" aria-label="Hoạt động học 30 ngày">
      <h3>Hoạt động học trong 30 ngày</h3>
      <div className="student-activity-bars" role="img" aria-label="Biểu đồ hoạt động học theo ngày">
        {data.map((item) => (
          <span
            key={item.date}
            className={item.count ? "activity-bar active" : "activity-bar"}
            style={{ height: `${item.count ? Math.max(12, (item.count / maximum) * 100) : 4}%` }}
            title={`${item.date}: ${item.count} hoạt động`}
          />
        ))}
      </div>
      <div className="student-activity-axis"><span>{data[0]?.date.slice(5)}</span><span>30 ngày gần nhất</span><span>{data.at(-1)?.date.slice(5)}</span></div>
    </article>
  );
}

export default function StatisticsPage() {
  const token = useSyncExternalStore(subscribeAuth, getTokenSnapshot, getServerTokenSnapshot);
  const [sortBy, setSortBy] = useState("revenue");
  const [order, setOrder] = useState("desc");
  const [period, setPeriod] = useState("month");
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [error, setError] = useState("");
  const [loadedRequestKey, setLoadedRequestKey] = useState("");
  const requestKey = token ? `${token}:${sortBy}:${order}:${period}` : "";
  const loading = Boolean(token && loadedRequestKey !== requestKey);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const query = new URLSearchParams({ sortBy, order, period });
    void fetch(`${apiUrl}/statistics/me?${query}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Không thể tải thống kê.");
        if (active) {
          setStatistics(result as Statistics);
          setError("");
          setLoadedRequestKey(requestKey);
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : "Không thể tải thống kê.");
          setLoadedRequestKey(requestKey);
        }
      });
    return () => {
      active = false;
    };
  }, [token, sortBy, order, period, requestKey]);

  return (
    <main className="statistics-page">
      <header className="statistics-heading">
        <p className="eyebrow"><BarChart3 size={15} /> TỔNG QUAN</p>
        <h1>Thống kê.</h1>
        <p>Theo dõi hoạt động học tập, khóa học và hiệu quả giảng dạy của bạn.</p>
      </header>
      {token ? (
        <nav className="statistics-periods" aria-label="Khoảng thời gian thống kê">
          {[
            ["day", "Theo ngày"],
            ["week", "Theo tuần"],
            ["month", "Theo tháng"],
            ["quarter", "Theo quý"],
            ["year", "Theo năm"],
          ].map(([value, label]) => (
            <button key={value} type="button" className={period === value ? "active" : ""} onClick={() => setPeriod(value)}>
              {label}
            </button>
          ))}
        </nav>
      ) : null}
      {!token ? (
        <p className="statistics-notice">Đăng nhập để xem thống kê cá nhân. <Link href="/login">Đăng nhập</Link></p>
      ) : loading ? (
        <p className="statistics-notice">Đang tải thống kê…</p>
      ) : error ? (
        <p className="statistics-error" role="alert">{error}</p>
      ) : statistics?.role === "ADMIN" ? (
        <section className="statistics-grid" aria-label="Thống kê quản trị">
          <article className="statistics-card"><Users /><span>Tài khoản</span><strong>{formatNumber(statistics.users)}</strong></article>
          <article className="statistics-card"><BookOpen /><span>Khóa học đang hoạt động</span><strong>{formatNumber(statistics.courses)}</strong></article>
          <article className="statistics-card"><Users /><span>Tài khoản mới {statistics.periodLabel?.toLowerCase()}</span><strong>{formatNumber(statistics.periodUsers ?? 0)}</strong></article>
          <article className="statistics-card"><BookOpen /><span>Khóa học mới {statistics.periodLabel?.toLowerCase()}</span><strong>{formatNumber(statistics.periodCourses ?? 0)}</strong></article>
          <article className="statistics-card"><Users /><span>Đang online · {statistics.onlineWindowMinutes} phút</span><strong>{formatNumber(statistics.onlineUsers)}</strong></article>
        </section>
      ) : statistics?.role === "STUDENT" ? (
        <>
          <section className="statistics-grid" aria-label="Thống kê học tập tổng hợp">
            <article className="statistics-card"><BookOpen /><span>Khóa học đã đăng ký</span><strong>{formatNumber(statistics.enrolledCourses)}</strong></article>
            <article className="statistics-card"><Target /><span>Bài học đã hoàn thành</span><strong>{formatNumber(statistics.completedLessons)} / {formatNumber(statistics.totalLessons)}</strong></article>
            <article className="statistics-card"><Clock3 /><span>Tổng thời gian học</span><strong>{formatNumber(statistics.learningMinutes)} phút</strong></article>
            <article className="statistics-card"><Trophy /><span>Chứng chỉ đạt được</span><strong>{formatNumber(statistics.certificates.length)}</strong></article>
          </section>

          <section className="statistics-panel statistics-charts-panel" aria-labelledby="student-overview-heading">
            <div className="statistics-panel-heading">
              <div><p className="eyebrow"><TrendingUp size={14} /> TIẾN ĐỘ TỔNG QUAN</p><h2 id="student-overview-heading">Kết quả học tập của bạn</h2></div>
              <span className="statistics-chart-period">{formatNumber(statistics.lessonProgressEventsThisWeek)} hoạt động trong 7 ngày qua</span>
            </div>
            <div className="student-overview-grid">
              <article className="student-progress-ring" style={{ "--progress": `${statistics.completionPercent * 3.6}deg` } as CSSProperties}>
                <div><strong>{statistics.completionPercent}%</strong><span>Hoàn thành</span></div>
              </article>
              <StudentActivityChart data={statistics.dailyActivity} />
            </div>
          </section>

          <section className="statistics-panel" aria-labelledby="course-progress-heading">
            <div className="statistics-panel-heading">
              <div><p className="eyebrow">CHI TIẾT TỪNG KHÓA</p><h2 id="course-progress-heading">Tiến độ khóa học</h2></div>
              <span className="statistics-chart-period">{statistics.activeDaysThisWeek} / 7 ngày học trong tuần</span>
            </div>
            {statistics.courseProgress.length ? (
              <div className="student-course-progress">
                {statistics.courseProgress.map((course) => (
                  <article key={course.id}>
                    <div className="statistics-chart-label">
                      <Link href={`/courses/${course.id}`}>{course.title}</Link>
                      <strong>{course.progressPercent}%</strong>
                    </div>
                    <div className="statistics-chart-track" aria-label={`${course.progressPercent}% hoàn thành`}>
                      <span style={{ width: `${course.progressPercent}%` }} />
                    </div>
                    <small>{course.completedLessons}/{course.totalLessons} bài học đã hoàn thành</small>
                  </article>
                ))}
              </div>
            ) : <p className="statistics-notice">Bạn chưa đăng ký khóa học nào.</p>}
          </section>

          <section className="student-detail-grid" aria-label="Thống kê quiz và chứng chỉ">
            <article className="statistics-panel student-detail-card">
              <p className="eyebrow"><BarChart3 size={14} /> KẾT QUẢ QUIZ</p>
              <div className="student-detail-metrics">
                <div><span>Lần làm quiz</span><strong>{formatNumber(statistics.quizAttempts)}</strong></div>
                <div><span>Quiz đã đạt</span><strong>{formatNumber(statistics.passedQuizAttempts)}</strong></div>
                <div><span>Điểm trung bình</span><strong>{statistics.averageQuizScore}%</strong></div>
              </div>
            </article>
            <article className="statistics-panel student-detail-card">
              <p className="eyebrow"><Trophy size={14} /> CHỨNG CHỈ</p>
              {statistics.certificates.length ? (
                <ul className="student-certificate-list">
                  {statistics.certificates.map((certificate) => (
                    <li key={certificate.id}>
                      <div><strong>{certificate.courseTitle}</strong><small>Đạt {certificate.scorePercent}%</small></div>
                      <time>{new Date(certificate.issuedAt).toLocaleDateString("vi-VN")}</time>
                    </li>
                  ))}
                </ul>
              ) : <p className="statistics-notice">Chưa có chứng chỉ nào.</p>}
            </article>
          </section>
        </>
      ) : statistics?.role === "INSTRUCTOR" ? (
        <>
          <section className="statistics-grid" aria-label="Thống kê giảng viên">
            <article className="statistics-card"><BarChart3 /><span>Doanh thu đã thanh toán</span><strong>{formatCurrency(statistics.totalRevenue)}</strong></article>
            <article className="statistics-card"><BookOpen /><span>Khóa học đang quản lý</span><strong>{formatNumber(statistics.courses.length)}</strong></article>
            <article className="statistics-card"><MessageSquare /><span>Đánh giá</span><strong>{formatNumber(statistics.courses.reduce((total, course) => total + course.reviews, 0))}</strong></article>
            <article className="statistics-card"><Users /><span>Tổng lượt đăng ký</span><strong>{formatNumber(statistics.courses.reduce((total, course) => total + course.enrollments, 0))}</strong></article>
          </section>
          <section className="statistics-panel statistics-export-panel">
            <div>
              <p className="eyebrow">XUẤT BÁO CÁO</p>
              <h2>Báo cáo chi tiết giảng viên</h2>
              <p>Tải PDF gồm tổng quan, từng khóa học và phản hồi gần đây.</p>
            </div>
            <button
              type="button"
              className="statistics-export-button"
              onClick={async () => {
                const response = await fetch(`${apiUrl}/statistics/me/pdf?period=${encodeURIComponent(period)}`, {
                  headers: { Authorization: `Bearer ${token}` },
                });
                if (!response.ok) {
                  setError("Không thể xuất báo cáo PDF.");
                  return;
                }
                const blob = await response.blob();
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = "thong-ke-giang-vien.pdf";
                link.click();
                URL.revokeObjectURL(url);
              }}
            >
              <Download size={16} /> Xuất PDF
            </button>
          </section>
          <section className="statistics-panel statistics-charts-panel" aria-labelledby="course-charts-heading">
            <div className="statistics-panel-heading">
              <div><p className="eyebrow"><TrendingUp size={14} /> BIỂU ĐỒ TRỰC QUAN</p><h2 id="course-charts-heading">So sánh hiệu quả từng khóa học</h2></div>
              <span className="statistics-chart-period">Hoạt động học trong {statistics.activityWindowDays} ngày gần nhất</span>
            </div>
            <div className="statistics-chart-grid">
              <CourseMetricChart title="Lượt đăng ký" courses={statistics.courses} metric="enrollments" formatValue={formatNumber} />
              <CourseMetricChart title="Hoạt động học" courses={statistics.courses} metric="activity" formatValue={formatNumber} />
              <CourseMetricChart title="Doanh thu" courses={statistics.courses} metric="revenue" formatValue={formatCurrency} />
            </div>
          </section>
          <section className="statistics-panel">
            <div className="statistics-panel-heading">
              <div><p className="eyebrow">HIỆU QUẢ KHÓA HỌC</p><h2>Hoạt động 30 ngày gần nhất</h2></div>
              <label className="statistics-sort"><ArrowDownUp size={15} /> Sắp xếp
                <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
                  <option value="revenue">Doanh thu</option>
                  <option value="activity">Tần suất học</option>
                  <option value="reviews">Đánh giá</option>
                  <option value="enrollments">Học viên</option>
                </select>
                <button type="button" onClick={() => setOrder(order === "desc" ? "asc" : "desc")}>
                  {order === "desc" ? "Giảm dần" : "Tăng dần"}
                </button>
              </label>
            </div>
            {statistics.courses.length === 0 ? <p className="statistics-notice">Bạn chưa có khóa học nào.</p> : (
              <div className="statistics-table-wrap">
                <table className="statistics-table">
                  <thead><tr><th>Khóa học</th><th>Học viên</th><th>Hoạt động học</th><th>Đánh giá</th><th>Doanh thu</th></tr></thead>
                  <tbody>{statistics.courses.map((course) => (
                    <tr key={course.id}>
                      <td><Link href={`/courses/${course.id}`}>{course.title}</Link><small>{course.status === "PUBLISHED" ? "Đã xuất bản" : course.status === "DRAFT" ? "Bản nháp" : "Đã lưu trữ"}</small></td>
                      <td>{formatNumber(course.enrollments)}</td>
                      <td>{formatNumber(course.activity)}</td>
                      <td>{formatNumber(course.reviews)}</td>
                      <td>{formatCurrency(course.revenue)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>
          <section className="statistics-panel">
            <div className="statistics-panel-heading"><div><p className="eyebrow">PHẢN HỒI MỚI</p><h2>Đánh giá khóa học</h2></div><Link href="/feedback">Xem tất cả</Link></div>
            {statistics.recentReviews.length === 0 ? <p className="statistics-notice">Chưa có đánh giá nào.</p> : <ul className="statistics-review-list">
              {statistics.recentReviews.map((review) => <li key={review.id}><span>{review.course.title} · {review.user.name}</span><strong>{"★".repeat(review.rating)}</strong><p>{review.comment}</p></li>)}
            </ul>}
          </section>
        </>
      ) : null}
    </main>
  );
}
