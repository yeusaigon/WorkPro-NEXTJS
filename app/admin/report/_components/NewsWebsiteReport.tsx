"use client";

import "../report.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { addDoc, collection, getDocs } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";

interface NewsWebsiteReportProps {
  user: any;
  selMonth: number; // 0-11
  setSelMonth: (m: number) => void;
  selYear: number;
  setSelYear: (y: number) => void;
  showToast: (message: string, type?: "success" | "error" | "warning" | "info") => void;
}

export interface IUHNewsItem {
  id: string;
  title: string;
  date: string;
  display_date: string;
  link: string;
  thumbnail: string;
  type: "tin_tuc" | "thong_bao";
  type_label: string;
  scenario_id?: string;
  category?: string;
  scenario_name?: string;
  tags?: string[];
}

const MONTH_LABELS = [
  "Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6",
  "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12"
];

const PILLARS_LIST = [
  "Tất cả trụ cột",
  "1. Đào tạo & ĐBCL",
  "2. Tuyển sinh & Khảo thí",
  "3. Nghiên cứu & ĐMST",
  "4. Hợp tác Doanh nghiệp",
  "5. Hợp tác Quốc tế",
  "6. CSVC & Chuyển đổi số",
  "7. Đoàn - Hội & Sinh viên",
  "8. Đảng bộ & Công đoàn",
  "9. Xếp hạng & Thành tựu",
  "10. Dấu ấn 70 năm & Trách nhiệm XH",
];

export default function NewsWebsiteReport({
  user,
  selMonth,
  setSelMonth,
  selYear,
  setSelYear,
  showToast,
}: NewsWebsiteReportProps) {
  const db = useMemo(() => getFirebaseDb(), []);
  const newsMonth = selMonth + 1;
  const newsYear = selYear;

  const [loading, setLoading] = useState(false);
  const [allItems, setAllItems] = useState<IUHNewsItem[]>([]);
  const [isPushingToTasks, setIsPushingToTasks] = useState(false);

  // Filters
  const [typeFilter, setTypeFilter] = useState<"all" | "tin_tuc" | "thong_bao">("all");
  const [selectedPillar, setSelectedPillar] = useState<string>("Tất cả trụ cột");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Sub-tabs: "list" | "summary"
  const [activeTab, setActiveTab] = useState<"list" | "summary">("list");

  // Load news data
  const loadNewsData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/data/iuh_news.json?_t=" + Date.now());
      if (res.ok) {
        const data: IUHNewsItem[] = await res.json();
        setAllItems(data);
      }
    } catch (err) {
      console.warn("Không thể nạp dữ liệu iuh_news.json:", err);
      showToast("Không thể tải danh sách tin tức IUH.", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadNewsData();
  }, [loadNewsData]);

  // Filter items by selected month and year
  const monthItems = useMemo(() => {
    const mStr = String(newsMonth).padStart(2, "0");
    const yStr = String(newsYear);

    return allItems.filter((item) => {
      if (!item.date) return false;
      const parts = item.date.split("-");
      if (parts.length >= 2) {
        return parts[0] === yStr && parts[1] === mStr;
      }
      return false;
    });
  }, [allItems, newsYear, newsMonth]);

  // Automatically select all items of the current month
  useEffect(() => {
    setSelectedIds(new Set(monthItems.map((i) => i.id)));
  }, [monthItems]);

  // Search & pillar filters
  const filteredItems = useMemo(() => {
    return monthItems.filter((item) => {
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (selectedPillar !== "Tất cả trụ cột" && item.category !== selectedPillar) return false;
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchesTitle = item.title.toLowerCase().includes(term);
        const matchesScenario = item.scenario_name?.toLowerCase().includes(term);
        if (!matchesTitle && !matchesScenario) return false;
      }
      return true;
    });
  }, [monthItems, typeFilter, selectedPillar, searchTerm]);

  // Toggle selection
  const handleToggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleAll = (selectAll: boolean) => {
    if (selectAll) {
      setSelectedIds(new Set(filteredItems.map((i) => i.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  // Build report string for Section I.1
  const selectedList = useMemo(() => {
    return monthItems.filter((i) => selectedIds.has(i.id));
  }, [monthItems, selectedIds]);

  const reportString = useMemo(() => {
    if (selectedList.length === 0) return "";
    return selectedList
      .map((i) => `+ Cập nhật tin tức trên Website IUH: ${i.title} (${i.display_date})`)
      .join("\n");
  }, [selectedList]);

  // Copy to clipboard
  const handleCopy = () => {
    if (!reportString) {
      showToast("Chưa có tin bài nào được chọn.", "warning");
      return;
    }
    navigator.clipboard.writeText(reportString);
    showToast(`Đã sao chép ${selectedList.length} dòng tin bài vào bộ nhớ tạm!`, "success");
  };

  // Push to Personal Monthly Tasks (Section I.1)
  const handlePushToTasks = async () => {
    if (!user) {
      showToast("Vui lòng đăng nhập để lưu vào công việc cá nhân.", "warning");
      return;
    }
    if (selectedList.length === 0) {
      showToast("Chưa chọn tin bài nào để nạp.", "warning");
      return;
    }

    setIsPushingToTasks(true);
    let count = 0;
    try {
      const tasksCol = collection(db, "users", user.uid, "tasks");
      for (const item of selectedList) {
        await addDoc(tasksCol, {
          title: `Cập nhật tin tức trên Website IUH: ${item.title}`,
          category: "tin_bai",
          priority: "Quan trọng",
          startDate: item.date,
          endDate: item.date,
          dueDate: item.date,
          location: "Website IUH (iuh.edu.vn)",
          description: `Bài viết xuất bản trên Cổng thông tin IUH: ${item.link}. Phân loại: ${item.type_label}. ${item.scenario_name ? `Kịch bản: ${item.scenario_name}` : ""}`.trim(),
          status: "done",
          isRecurring: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        count++;
      }
      showToast(`Đã nạp thành công ${count} tin bài vào Báo cáo tháng Mục I.1!`, "success");
    } catch (err) {
      console.error("Lỗi nạp tin bài:", err);
      showToast("Không thể nạp vào Báo cáo tháng.", "error");
    } finally {
      setIsPushingToTasks(false);
    }
  };

  return (
    <div className="rp-sub-module">
      {/* ── Control Bar ── */}
      <div className="rp-sub-toolbar">
        <div className="rp-sub-toolbar-left">
          <div className="rp-select-group">
            <span className="rp-select-label">Tháng:</span>
            <select
              className="rp-select"
              value={selMonth}
              onChange={(e) => setSelMonth(Number(e.target.value))}
            >
              {MONTH_LABELS.map((m, idx) => (
                <option key={idx} value={idx}>{m}</option>
              ))}
            </select>
            <select
              className="rp-select"
              value={selYear}
              onChange={(e) => setSelYear(Number(e.target.value))}
            >
              {[2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <div className="rp-toolbar-divider" />

          {/* Quick Pillar Filter */}
          <div className="rp-select-group">
            <select
              className="rp-select"
              value={selectedPillar}
              onChange={(e) => setSelectedPillar(e.target.value)}
            >
              {PILLARS_LIST.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>

          <input
            type="text"
            className="rp-input-search"
            placeholder="Tìm kiếm tin bài..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="rp-sub-toolbar-right">
          <button
            type="button"
            className="rp-btn-action rp-btn-copy"
            onClick={handleCopy}
            disabled={selectedList.length === 0}
            title="Sao chép các dòng tin bài đã chọn vào bộ nhớ tạm"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            <span>Sao chép đoạn văn</span>
          </button>

          <button
            type="button"
            className="rp-btn-action rp-btn-push"
            onClick={handlePushToTasks}
            disabled={isPushingToTasks || selectedList.length === 0}
            title="Nạp các tin bài đã chọn vào Công việc & Báo cáo tháng Mục I.1"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="8.5" cy="7" r="4" />
              <line x1="20" y1="8" x2="20" y2="14" />
              <line x1="23" y1="11" x2="17" y2="11" />
            </svg>
            <span>{isPushingToTasks ? "Đang nạp..." : "+ Nạp vào Mục I.1"}</span>
          </button>
        </div>
      </div>

      {/* ── Sub Navigation Tabs ── */}
      <div className="rp-sub-nav">
        <div className="rp-sub-tabs">
          <button
            type="button"
            className={`rp-sub-tab ${activeTab === "list" ? "active" : ""}`}
            onClick={() => setActiveTab("list")}
          >
            <span className="rp-sub-tab-title">Danh mục Tin bài</span>
            <span className="rp-sub-tab-badge">{selectedList.length}/{monthItems.length}</span>
          </button>
          <button
            type="button"
            className={`rp-sub-tab ${activeTab === "summary" ? "active" : ""}`}
            onClick={() => setActiveTab("summary")}
          >
            <span className="rp-sub-tab-title">Đoạn văn Tổng hợp (Mục I.1)</span>
          </button>
        </div>

        {/* Type Filter Pills */}
        <div className="rp-filter-pills">
          <button
            type="button"
            className={`rp-filter-pill ${typeFilter === "all" ? "active" : ""}`}
            onClick={() => setTypeFilter("all")}
          >
            Tất cả ({monthItems.length})
          </button>
          <button
            type="button"
            className={`rp-filter-pill ${typeFilter === "tin_tuc" ? "active" : ""}`}
            onClick={() => setTypeFilter("tin_tuc")}
          >
            Tin tức ({monthItems.filter((i) => i.type === "tin_tuc").length})
          </button>
          <button
            type="button"
            className={`rp-filter-pill ${typeFilter === "thong_bao" ? "active" : ""}`}
            onClick={() => setTypeFilter("thong_bao")}
          >
            Thông báo ({monthItems.filter((i) => i.type === "thong_bao").length})
          </button>
        </div>
      </div>

      {/* ── Main Tab Contents ── */}
      <div className="rp-sub-body">
        {activeTab === "list" && (
          <div className="rp-card">
            <div className="rp-card-header">
              <div>
                <h3 className="rp-card-title">Tin tức & Thông báo Cổng thông tin IUH Tháng {newsMonth}/{newsYear}</h3>
                <p className="rp-card-desc">
                  Dữ liệu được tự động đồng bộ từ website chính thức của Trường (iuh.edu.vn).
                </p>
              </div>
              <div className="rp-card-actions">
                <button
                  type="button"
                  className="rp-btn-sm"
                  onClick={() => handleToggleAll(true)}
                >
                  Chọn tất cả
                </button>
                <button
                  type="button"
                  className="rp-btn-sm"
                  onClick={() => handleToggleAll(false)}
                >
                  Bỏ chọn tất cả
                </button>
              </div>
            </div>

            {loading ? (
              <div className="rp-loading-state">
                <div className="rp-spinner" />
                <span>Đang tải danh sách bài viết từ Cổng thông tin IUH...</span>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="rp-empty-state">
                <span>Không có tin tức hoặc thông báo nào trong Tháng {newsMonth}/{newsYear} khớp với bộ lọc.</span>
              </div>
            ) : (
              <div className="rp-table-wrapper">
                <table className="rp-table">
                  <thead>
                    <tr>
                      <th style={{ width: "42px", textAlign: "center" }}>#</th>
                      <th style={{ width: "110px" }}>Ngày đăng</th>
                      <th style={{ width: "110px" }}>Loại tin</th>
                      <th>Tiêu đề bài viết</th>
                      <th style={{ width: "200px" }}>Trụ cột phát triển</th>
                      <th style={{ width: "90px", textAlign: "center" }}>Liên kết</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map((item) => (
                      <tr key={item.id} className={selectedIds.has(item.id) ? "row-selected" : "row-unselected"}>
                        <td style={{ textAlign: "center" }}>
                          <input
                            type="checkbox"
                            checked={selectedIds.has(item.id)}
                            onChange={() => handleToggle(item.id)}
                          />
                        </td>
                        <td>
                          <span className="rp-tag-date">{item.display_date}</span>
                        </td>
                        <td>
                          <span className={`rp-tag-type ${item.type === "thong_bao" ? "tag-notify" : "tag-news"}`}>
                            {item.type_label}
                          </span>
                        </td>
                        <td>
                          <span className="rp-event-title">{item.title}</span>
                          {item.scenario_name && <span className="rp-event-sub">{item.scenario_name}</span>}
                        </td>
                        <td>
                          <span className="rp-tag-pillar">{item.category || "Chung"}</span>
                        </td>
                        <td style={{ textAlign: "center" }}>
                          <a
                            href={item.link}
                            target="_blank"
                            rel="noreferrer"
                            className="rp-link-btn"
                            title="Mở bài viết trên iuh.edu.vn"
                          >
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                              <polyline points="15 3 21 3 21 9" />
                              <line x1="10" y1="14" x2="21" y2="3" />
                            </svg>
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === "summary" && (
          <div className="rp-card">
            <div className="rp-card-header">
              <div>
                <h3 className="rp-card-title">Đoạn văn nạp Báo cáo tháng Mục I.1 (Cập nhật Website IUH)</h3>
                <p className="rp-card-desc">
                  Mỗi bài viết được tạo thành một dòng bắt đầu bằng dấu + kèm ngày xuất bản.
                </p>
              </div>
              <div className="rp-card-actions">
                <button
                  type="button"
                  className="rp-btn-sm rp-btn-primary"
                  onClick={handleCopy}
                  disabled={!reportString}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <span>Sao chép đoạn văn</span>
                </button>
              </div>
            </div>

            <textarea
              className="rp-textarea"
              rows={12}
              value={reportString}
              readOnly
              placeholder="Chưa có tin bài nào được chọn..."
            />
          </div>
        )}
      </div>
    </div>
  );
}
