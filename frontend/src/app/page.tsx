"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowDownWideNarrow, ArrowLeft, ArrowRight, ArrowUpRight, Award, BookOpenCheck, Search, SlidersHorizontal, Sparkles, WandSparkles } from "lucide-react";
import CourseCard from "@/components/CourseCard";
import { courseFromApi, type Course } from "@/lib/courses";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";
const coursesPerPage = 12;
const subscribeAuth = (callback: () => void) => {
  window.addEventListener("storage", callback);
  window.addEventListener("hocmo-auth-changed", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("hocmo-auth-changed", callback);
  };
};
const getAuthToken = () => localStorage.getItem("hocmo_access_token");
const getServerToken = () => null;

export default function HomePage() {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("Tất cả");
  const [activeLevel, setActiveLevel] = useState("Tất cả");
  const [activeCertification, setActiveCertification] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState("featured");
  const [page, setPage] = useState(1);
  const [apiCourses, setApiCourses] = useState<Course[]>([]);
  const [apiCategories, setApiCategories] = useState<string[]>([]);
  const [apiLevels, setApiLevels] = useState<string[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [coursesError, setCoursesError] = useState("");
  const [recommendations, setRecommendations] = useState<Course[]>([]);
  const token = useSyncExternalStore(subscribeAuth, getAuthToken, getServerToken);

  useEffect(() => {
    let active = true;
    fetch(`${apiUrl}/courses/filters`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Không thể tải danh mục khóa học.");
        return response.json();
      })
      .then((filters) => {
        if (active && Array.isArray(filters.categories)) setApiCategories(filters.categories);
        if (active && Array.isArray(filters.levels)) setApiLevels(filters.levels);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const token = localStorage.getItem("hocmo_access_token");
    fetch(`${apiUrl}/courses?limit=100`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((result) => {
        if (cancelled) return;
        if (!Array.isArray(result.items)) throw new Error("Dữ liệu khóa học từ máy chủ không hợp lệ.");
        setApiCourses(result.items.map((item: Record<string, unknown>) => courseFromApi(item)));
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setCoursesError(requestError instanceof Error ? requestError.message : "Không thể kết nối máy chủ.");
        }
      })
      .finally(() => {
        if (!cancelled) setCoursesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!token) return;
    fetch(`${apiUrl}/courses/recommendations/me?limit=6`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Không thể tải gợi ý khóa học.");
        return response.json();
      })
      .then((result) => {
        if (cancelled) return;
        setRecommendations((result.items ?? []).map((item: Record<string, unknown>) => courseFromApi(item)));
      })
      .catch(() => {
        if (!cancelled) setRecommendations([]);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const certificationGroups = useMemo(() => {
    const groups = new Map<string, { name: string; courses: Course[] }>();
    for (const course of apiCourses) {
      for (const rawName of course.certifications ?? []) {
        const name = rawName.trim();
        if (!name) continue;
        const key = name.toLocaleLowerCase("vi");
        const group = groups.get(key) ?? { name, courses: [] };
        if (!group.courses.some(({ id }) => id === course.id)) group.courses.push(course);
        groups.set(key, group);
      }
    }
    return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, "vi"));
  }, [apiCourses]);

  const visibleCourses = useMemo(() => {
    const source = apiCourses;
    const normalizedQuery = query.trim().toLocaleLowerCase("vi");
    const filtered = source.filter((course) => {
      const matchesCategory = activeCategory === "Tất cả" || course.category === activeCategory;
      const matchesLevel = activeLevel === "Tất cả" || course.level === activeLevel;
      const matchesCertification =
        !activeCertification ||
        course.certifications?.some(
          (certification) => certification.toLocaleLowerCase("vi") === activeCertification.toLocaleLowerCase("vi"),
        );
      const searchText = `${course.title} ${course.category} ${course.tags?.join(" ") ?? ""} ${course.certifications?.join(" ") ?? ""} ${course.instructor} ${course.description}`;
      return matchesCategory && matchesLevel && matchesCertification && searchText.toLocaleLowerCase("vi").includes(normalizedQuery);
    });
    if (sortBy === "price-low") return [...filtered].sort((a, b) => a.price - b.price);
    if (sortBy === "rating") return [...filtered].sort((a, b) => b.rating - a.rating);
    return filtered;
  }, [activeCategory, activeCertification, activeLevel, apiCourses, query, sortBy]);
  const pageCount = Math.max(1, Math.ceil(visibleCourses.length / coursesPerPage));
  const currentPage = Math.min(page, pageCount);
  const pageCourses = visibleCourses.slice(
    (currentPage - 1) * coursesPerPage,
    currentPage * coursesPerPage,
  );

  function searchCourses(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    const search = query.trim();
    const accessToken = localStorage.getItem("hocmo_access_token");
    if (search && accessToken) {
      const params = new URLSearchParams({ q: search, page: "1", limit: "1" });
      void fetch(`${apiUrl}/courses?${params}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      }).then((response) => {
        if (!response.ok) {
          console.error("Không thể ghi nhận lượt tìm kiếm khóa học.");
        }
      }).catch((error: unknown) => {
        console.error("Không thể ghi nhận lượt tìm kiếm khóa học.", error);
      });
    }
    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
  }

  function selectCertification(name: string) {
    setActiveCertification(name);
    setActiveCategory("Tất cả");
    setActiveLevel("Tất cả");
    setQuery("");
    setPage(1);
    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <main className="marketplace-home">
      <section className="marketplace-hero">
        <div className="marketplace-shell marketplace-hero-grid">
          <div className="marketplace-copy">
            <nav className="marketplace-breadcrumb" aria-label="Breadcrumb"><Link href="/">Trang chủ</Link><span>/</span><span>Phát triển</span></nav>
            <p className="eyebrow"><Sparkles size={15} /> HỌC TẬP THEO MỤC TIÊU</p>
            <h1>Phát triển kỹ năng.<br /><span>Mở rộng lựa chọn.</span></h1>
            <p className="marketplace-lead">Khám phá khóa học lập trình, cloud, dữ liệu và nhiều kỹ năng công nghệ khác — học theo nhịp của bạn.</p>
            <form className="marketplace-search" onSubmit={searchCourses}>
              <Search size={20} aria-hidden="true" />
              <input
                aria-label="Tìm khóa học"
                placeholder="Bạn muốn học kỹ năng nào?"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <button type="submit">Tìm khóa học</button>
            </form>
            <div className="marketplace-topic-links">
              <span>Danh mục phổ biến</span>
              {apiCategories.slice(0, 4).map((category) => (
                <button type="button" key={category} onClick={() => {
                  setActiveCategory(category);
                  setActiveLevel("Tất cả");
                  setActiveCertification(null);
                  setQuery("");
                  setPage(1);
                  document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
                }}>{category}</button>
              ))}
            </div>
          </div>
          <aside className="marketplace-highlight">
            <div className="marketplace-highlight-icon"><BookOpenCheck size={25} /></div>
            <p className="marketplace-highlight-label">BƯỚC TIẾP THEO CỦA BẠN</p>
            <h2>Học một kỹ năng.<br />Tiến gần mục tiêu.</h2>
            <p>Từ kiến thức nền tảng đến lộ trình ôn tập chứng chỉ, chọn cách học phù hợp với hành trình riêng.</p>
            <a href="#certifications">Khám phá lộ trình chứng chỉ <ArrowUpRight size={17} /></a>
            <div className="marketplace-highlight-footer"><span>Khóa học linh hoạt</span><span>·</span><span>Quiz luyện tập</span><span>·</span><span>Học mọi lúc</span></div>
          </aside>
        </div>
      </section>

      <section className="certification-section marketplace-shell" id="certifications" aria-labelledby="certifications-heading">
        <div className="marketplace-section-heading">
          <div>
            <p className="eyebrow"><Award size={15} /> HỌC ĐỂ ĐẠT CHỨNG CHỈ</p>
            <h2 id="certifications-heading">Lộ trình ôn thi chứng chỉ</h2>
            <p>Chọn chứng chỉ để xem các khóa học có liên quan. Quiz luyện tập có sẵn bên trong khóa học khi được giảng viên đăng.</p>
          </div>
          <span className="certification-count">{certificationGroups.length} lộ trình</span>
        </div>
        {coursesLoading ? (
          <div className="certification-empty" role="status">Đang tải lộ trình chứng chỉ…</div>
        ) : certificationGroups.length ? (
          <div className="certification-grid">
            {certificationGroups.map((group) => (
              <button className="certification-card" type="button" key={group.name} onClick={() => selectCertification(group.name)}>
                <span className="certification-card-icon"><Award size={19} /></span>
                <span className="certification-card-label">LỘ TRÌNH ÔN TẬP</span>
                <strong>{group.name}</strong>
                <span className="certification-card-footer">{group.courses.length} khóa học <ArrowUpRight size={16} /></span>
              </button>
            ))}
          </div>
        ) : (
          <div className="certification-empty">
            <Award size={24} />
            <div><strong>Chưa có lộ trình chứng chỉ</strong><p>Giảng viên có thể gắn tên chứng chỉ vào khóa học; lộ trình và các khóa liên quan sẽ hiển thị tại đây.</p></div>
          </div>
        )}
      </section>

      <section className="marketplace-shell marketplace-catalog" id="catalog">
        <div className="section-heading">
          <div>
            <p className="eyebrow section-eyebrow">THƯ VIỆN KHÓA HỌC <span>/{visibleCourses.length.toString().padStart(2, "0")}</span></p>
            <h2>Khóa học phát triển</h2>
          </div>
          <a className="text-link" href="#catalog">Khám phá tất cả <ArrowUpRight size={17} /></a>
        </div>

        <div className="marketplace-catalog-toolbar">
          <p>{visibleCourses.length} khóa học phù hợp{activeCertification ? ` với ${activeCertification}` : ""}</p>
          <label className="sort-control"><SlidersHorizontal size={16} /><span>Sắp xếp</span>
            <select aria-label="Sắp xếp khóa học" value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
              <option value="featured">Nổi bật</option><option value="rating">Đánh giá cao</option><option value="price-low">Giá thấp trước</option>
            </select><ArrowDownWideNarrow size={15} />
          </label>
        </div>

        <div className="marketplace-catalog-layout">
          <aside className="marketplace-filters" aria-label="Bộ lọc khóa học">
            <div className="marketplace-filter-heading"><strong>Bộ lọc</strong>
              {(activeCertification || activeCategory !== "Tất cả" || activeLevel !== "Tất cả") && (
                <button type="button" onClick={() => { setActiveCertification(null); setActiveCategory("Tất cả"); setActiveLevel("Tất cả"); setPage(1); }}>Xóa lọc</button>
              )}
            </div>
            {activeCertification && <div className="active-certification-filter"><Award size={15} /><span>{activeCertification}</span><button type="button" aria-label="Bỏ lọc chứng chỉ" onClick={() => setActiveCertification(null)}>×</button></div>}
            <fieldset>
              <legend>Danh mục</legend>
              {["Tất cả", ...apiCategories].map((category) => (
                <button className={activeCategory === category ? "marketplace-filter-option selected" : "marketplace-filter-option"} type="button" key={category} aria-pressed={activeCategory === category} onClick={() => { setActiveCategory(category); setPage(1); }}>
                  <span>{category}</span>{activeCategory === category && <span aria-hidden="true">✓</span>}
                </button>
              ))}
            </fieldset>
            {apiLevels.length > 0 && <fieldset>
              <legend>Cấp độ</legend>
              {["Tất cả", ...apiLevels].map((level) => (
                <button className={activeLevel === level ? "marketplace-filter-option selected" : "marketplace-filter-option"} type="button" key={level} aria-pressed={activeLevel === level} onClick={() => { setActiveLevel(level); setPage(1); }}>
                  <span>{level}</span>{activeLevel === level && <span aria-hidden="true">✓</span>}
                </button>
              ))}
            </fieldset>}
          </aside>
          <div className="marketplace-course-results">
            {coursesLoading ? (
              <div className="empty-results" role="status"><h3>Đang tải khóa học…</h3></div>
            ) : coursesError ? (
              <div className="empty-results" role="alert"><h3>Không thể tải khóa học</h3><p>{coursesError}</p></div>
            ) : visibleCourses.length ? (
              <div className="course-grid marketplace-course-grid">
                {pageCourses.map((course, index) => <CourseCard course={course} index={index} key={course.id} />)}
              </div>
            ) : (
              <div className="empty-results"><Search size={24} /><h3>{activeCertification ? "Chưa có khóa học gắn với chứng chỉ này" : apiCourses.length ? "Chưa tìm thấy khóa học phù hợp" : "Chưa có khóa học nào được xuất bản"}</h3><p>{activeCertification ? "Thử chọn lộ trình khác hoặc xem toàn bộ khóa học." : apiCourses.length ? "Thử một từ khóa khác hoặc thay đổi bộ lọc nhé." : "Các khóa học đã xuất bản sẽ hiển thị tại đây."}</p></div>
            )}
            {!coursesLoading && !coursesError && pageCount > 1 && (
              <nav className="course-pagination" aria-label="Phân trang khóa học">
                <button type="button" className="pagination-arrow" aria-label="Trang trước" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ArrowLeft size={16} /> Trước</button>
                <div className="pagination-pages">{Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => (
                  <button type="button" key={pageNumber} className={pageNumber === currentPage ? "pagination-page active" : "pagination-page"} aria-label={`Trang ${pageNumber}`} aria-current={pageNumber === currentPage ? "page" : undefined} onClick={() => setPage(pageNumber)}>{pageNumber}</button>
                ))}</div>
                <button type="button" className="pagination-arrow" aria-label="Trang sau" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Sau <ArrowRight size={16} /></button>
              </nav>
            )}
            <div className="catalog-footer"><span>Trang {currentPage}/{pageCount} · Hiển thị {pageCourses.length}/{visibleCourses.length} khóa học</span><span className="catalog-footer-mark">HỌC CÓ CHỦ ĐÍCH <ArrowUpRight size={15} /></span></div>
          </div>
        </div>
      </section>

      {token && recommendations.length > 0 && (
        <section className="recommendations-section" aria-labelledby="recommendations-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow section-eyebrow"><WandSparkles size={14} /> DÀNH RIÊNG CHO BẠN</p>
              <h2 id="recommendations-heading">Có thể bạn sẽ <em>thích.</em></h2>
            </div>
          </div>
          <div className="course-grid">
            {recommendations.map((course, index) => (
              <CourseCard
                course={course}
                index={index}
                key={course.id}
                onSelect={() => {
                  const token = localStorage.getItem("hocmo_access_token");
                  if (token) {
                    void fetch(`${apiUrl}/courses/${course.id}/recommendation-click`, {
                      method: "POST",
                      headers: { Authorization: `Bearer ${token}` },
                      keepalive: true,
                    });
                  }
                }}
              />
            ))}
          </div>
        </section>
      )}

      <section className="learning-note" id="about">
        <div className="note-number">02 / BẮT ĐẦU</div>
        <h2>Kỹ năng tốt không đến từ một đêm. <em>Nhưng có thể bắt đầu từ hôm nay.</em></h2>
        <a href="#catalog">Tìm bài học đầu tiên <ArrowUpRight size={18} /></a>
      </section>
    </main>
  );
}
