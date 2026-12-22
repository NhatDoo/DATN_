import Link from "next/link";
import { ArrowUpRight, BookOpenCheck, MessageSquare } from "lucide-react";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-main">
        <div className="site-footer-brand">
          <Link className="brand" href="/" aria-label="Học Mở - trang chủ">
            <span className="brand-mark"><BookOpenCheck size={19} strokeWidth={2.2} /></span>
            <span>học<span className="brand-light">mở</span><i>.</i></span>
          </Link>
          <p>Học kỹ năng thực tiễn, theo đuổi mục tiêu riêng và mở thêm cơ hội cho tương lai.</p>
        </div>
        <nav className="site-footer-links" aria-label="Liên kết khóa học">
          <h2>Khám phá</h2>
          <Link href="/#catalog">Tất cả khóa học</Link>
          <Link href="/#certifications">Lộ trình chứng chỉ</Link>
          <Link href="/my-courses">Khóa học của tôi</Link>
        </nav>
        <nav className="site-footer-links" aria-label="Thông tin Học Mở">
          <h2>Học Mở</h2>
          <Link href="/about">Về chúng tôi</Link>
          <Link href="/feedback">Phản hồi</Link>
          <Link href="/statistics">Thống kê học tập</Link>
        </nav>
        <div className="site-footer-contact">
          <h2>Phản hồi & hỗ trợ</h2>
          <p><MessageSquare size={17} /> Chia sẻ đánh giá về khóa học sau khi đăng ký học.</p>
          <Link className="site-footer-contact-link" href="/#catalog">Tìm khóa học để gửi đánh giá <ArrowUpRight size={16} /></Link>
          <p className="site-footer-contact-note">Xem đánh giá và trải nghiệm học viên trong cộng đồng.</p>
          <Link className="site-footer-contact-link" href="/feedback">Xem phản hồi cộng đồng <ArrowUpRight size={16} /></Link>
        </div>
      </div>
      <div className="site-footer-bottom">
        <span>© Học Mở. Học điều mình muốn.</span>
        <Link href="/feedback">Cần trợ giúp? Gửi phản hồi <ArrowUpRight size={14} /></Link>
      </div>
    </footer>
  );
}
