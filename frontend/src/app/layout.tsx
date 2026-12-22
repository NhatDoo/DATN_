import type { Metadata } from "next";
import Header from "@/components/Header";
import ChatWidget from "@/components/ChatWidget";
import SiteFooter from "@/components/SiteFooter";
import "./globals.css";

export const metadata: Metadata = {
  title: "Học Mở — Học điều mình muốn",
  description: "Khóa học thực tế để mở rộng kỹ năng và con đường của bạn.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi">
      <body><div className="app-shell"><Header />{children}<SiteFooter /></div><ChatWidget /></body>
    </html>
  );
}
