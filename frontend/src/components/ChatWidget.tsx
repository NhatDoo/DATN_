"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { Bot, LoaderCircle, MessageCircle, Send, X } from "lucide-react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";

type ChatCourse = {
  id: string;
  title: string;
  category: string;
  level: string;
  price: number;
};

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
  courses?: ChatCourse[];
};

function isChatCourse(value: unknown): value is ChatCourse {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "title" in value &&
    typeof value.title === "string" &&
    "category" in value &&
    typeof value.category === "string" &&
    "level" in value &&
    typeof value.level === "string" &&
    "price" in value &&
    typeof value.price === "number"
  );
}

function isChatResponse(value: unknown): value is { answer: string; courses: ChatCourse[] } {
  return (
    typeof value === "object" &&
    value !== null &&
    "answer" in value &&
    typeof value.answer === "string" &&
    "courses" in value &&
    Array.isArray(value.courses) &&
    value.courses.every(isChatCourse)
  );
}

function readErrorMessage(value: unknown) {
  if (typeof value !== "object" || value === null || !("message" in value)) {
    return "Trợ lý chưa thể trả lời. Vui lòng thử lại.";
  }
  const message = value.message;
  if (typeof message === "string") return message;
  if (Array.isArray(message) && message.every((item) => typeof item === "string")) {
    return message.join(", ");
  }
  return "Trợ lý chưa thể trả lời. Vui lòng thử lại.";
}

export default function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Chào bạn! Mình có thể giúp tìm khóa học phù hợp. Bạn muốn học chủ đề gì?",
    },
  ]);
  const messageListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messageListRef.current?.scrollTo({
      top: messageListRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, isSending]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = input.trim();
    if (!message || isSending) return;

    setInput("");
    setMessages((current) => [...current, { role: "user", text: message }]);
    setIsSending(true);
    try {
      const response = await fetch(`${apiUrl}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(readErrorMessage(result));
      if (!isChatResponse(result)) {
        throw new Error("Dữ liệu trả lời từ máy chủ không hợp lệ.");
      }
      setMessages((current) => [
        ...current,
        { role: "assistant", text: result.answer, courses: result.courses },
      ]);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          text: error instanceof Error ? error.message : "Trợ lý chưa thể trả lời. Vui lòng thử lại.",
        },
      ]);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="chat-widget">
      {isOpen && (
        <section className="chat-panel" aria-label="Trợ lý tư vấn khóa học">
          <header className="chat-header">
            <div className="chat-avatar"><Bot size={19} /></div>
            <div>
              <strong>Trợ lý Học Mở</strong>
              <span>Tư vấn khóa học</span>
            </div>
            <button
              className="chat-close"
              type="button"
              aria-label="Đóng trò chuyện"
              onClick={() => setIsOpen(false)}
            >
              <X size={18} />
            </button>
          </header>
          <div className="chat-messages" ref={messageListRef} aria-live="polite">
            {messages.map((message, index) => (
              <div className={`chat-message ${message.role}`} key={`${message.role}-${index}`}>
                <p>{message.text}</p>
                {message.courses && message.courses.length > 0 && (
                  <div className="chat-course-list">
                    {message.courses.map((course) => (
                      <Link
                        className="chat-course"
                        href={`/courses/${course.id}`}
                        key={course.id}
                        onClick={() => setIsOpen(false)}
                      >
                        <strong>{course.title}</strong>
                        <span>{course.category} · {course.level}</span>
                        <span>{course.price === 0 ? "Miễn phí" : `${course.price.toLocaleString("vi-VN")} ₫`}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {isSending && (
              <div className="chat-typing" role="status">
                <LoaderCircle size={15} className="chat-spinner" /> Đang tìm khóa học…
              </div>
            )}
          </div>
          <form className="chat-form" onSubmit={sendMessage}>
            <input
              aria-label="Tin nhắn cho trợ lý"
              maxLength={500}
              placeholder="Bạn muốn học gì?"
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
            <button type="submit" aria-label="Gửi tin nhắn" disabled={!input.trim() || isSending}>
              <Send size={17} />
            </button>
          </form>
        </section>
      )}
      <button
        className="chat-toggle"
        type="button"
        aria-label={isOpen ? "Đóng trợ lý tư vấn" : "Mở trợ lý tư vấn"}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? <X size={22} /> : <MessageCircle size={22} />}
      </button>
    </div>
  );
}
