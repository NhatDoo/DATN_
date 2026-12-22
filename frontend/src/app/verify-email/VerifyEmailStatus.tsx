"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";
type VerificationState = "loading" | "success" | "error";

export default function VerifyEmailStatus({
  token,
  pending = false,
}: {
  token: string | null;
  pending?: boolean;
}) {
  const [state, setState] = useState<VerificationState>(token || pending ? "loading" : "error");

  useEffect(() => {
    if (!token) return;

    fetch(`${apiUrl}/auth/verify-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then((response) => {
        if (!response.ok) throw new Error("Verification failed");
        setState("success");
      })
      .catch(() => setState("error"));
  }, [token]);

  return (
    <main className="auth-page">
      <section className="auth-main">
        <div className="auth-card">
          <div className="auth-eyebrow">XÁC NHẬN TÀI KHOẢN</div>
          <h2>{state === "loading" ? "Đang xác nhận…" : state === "success" ? "Email đã được xác nhận." : "Không thể xác nhận email."}</h2>
          <p className="auth-intro" role="status">
            {state === "loading" && "Vui lòng đợi trong giây lát."}
            {state === "success" && "Tài khoản đã sẵn sàng. Bạn có thể đăng nhập để tiếp tục."}
            {state === "error" && "Liên kết có thể đã hết hạn hoặc không hợp lệ. Hãy đăng ký lại hoặc yêu cầu gửi lại email."}
          </p>
          <Link className="auth-submit" href={state === "error" ? "/register" : "/login"}>
            {state === "error" ? "Tạo tài khoản mới" : "Đến trang đăng nhập"}
          </Link>
        </div>
      </section>
    </main>
  );
}