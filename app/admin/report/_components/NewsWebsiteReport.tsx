"use client";

import "../report.css";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, doc, getDocs, query, where, writeBatch } from "firebase/firestore";
import { sanitizePublicHttpUrl } from "@/lib/event-booking-constants";
import { getFirebaseDb } from "@/lib/firebase";
import NewsComparisonView from "./NewsComparisonView";
import NewsDirectorReportView from "./NewsDirectorReportView";
import { fetchLiveJsonData } from "@/lib/live-data-fetcher";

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
  type: "tin_tuc" | "thong_bao" | "nghien_cuu" | "hop_tac";
  type_label: string;
  views?: number;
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
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  // Filters
  const [typeFilter, setTypeFilter] = useState<"all" | "tin_tuc" | "thong_bao" | "nghien_cuu" | "hop_tac">("all");
  const [selectedPillar, setSelectedPillar] = useState<string>("Tất cả trụ cột");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sortBy, setSortBy] = useState<"date_desc" | "date_asc" | "views_desc" | "views_asc">("date_desc");
  const [includeViewsInReport, setIncludeViewsInReport] = useState<boolean>(true);

  // Period scope: single month or full year
  const [periodScope, setPeriodScope] = useState<"month" | "year">("month");

  // Sub-tabs: "list" | "director" | "summary" | "compare"
  const [activeTab, setActiveTab] = useState<"list" | "director" | "summary" | "compare">("list");

  // Load news data (Live GitHub Raw + Local Fallback)
  const loadNewsData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchLiveJsonData<IUHNewsItem>("iuh_news.json");
      setAllItems(data);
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

  const availableYears = useMemo(() => {
    const yearsSet = new Set<number>([2024, 2025, 2026, 2027, newsYear]);
    for (const item of allItems) {
      if (!item.date) continue;
      const y = parseInt(item.date.split("-")[0], 10);
      if (y >= 2020) yearsSet.add(y);
    }
    return Array.from(yearsSet).sort((a, b) => a - b);
  }, [allItems, newsYear]);

  const periodLabel = periodScope === "year" ? `Năm ${newsYear}` : `Tháng ${newsMonth}/${newsYear}`;
  const exportMonthArg = periodScope === "year" ? 0 : newsMonth;

  // Filter items by selected month/year or full year
  const monthItems = useMemo(() => {
    const mStr = String(newsMonth).padStart(2, "0");
    const yStr = String(newsYear);

    return allItems.filter((item) => {
      if (!item.date) return false;
      const parts = item.date.split("-");
      if (periodScope === "year") {
        return parts[0] === yStr;
      }
      if (parts.length >= 2) {
        return parts[0] === yStr && parts[1] === mStr;
      }
      return false;
    });
  }, [allItems, newsYear, newsMonth, periodScope]);

  // View count statistics
  const totalMonthViews = useMemo(() => {
    return monthItems.reduce((acc, i) => acc + (i.views || 0), 0);
  }, [monthItems]);

  const avgMonthViews = useMemo(() => {
    return monthItems.length > 0 ? Math.round(totalMonthViews / monthItems.length) : 0;
  }, [monthItems, totalMonthViews]);

  const topViewedItem = useMemo((): IUHNewsItem | null => {
    let top: IUHNewsItem | null = null;
    for (const i of monthItems) {
      if (!top || (i.views || 0) > (top.views || 0)) {
        top = i;
      }
    }
    return top;
  }, [monthItems]);

  // Automatically select all items of the current month
  useEffect(() => {
    setSelectedIds(new Set(monthItems.map((i) => i.id)));
  }, [monthItems]);

  // Search, pillar & sorting filters
  const filteredItems = useMemo(() => {
    const list = monthItems.filter((item) => {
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

    list.sort((a, b) => {
      if (sortBy === "views_desc") {
        return (b.views || 0) - (a.views || 0);
      }
      if (sortBy === "views_asc") {
        return (a.views || 0) - (b.views || 0);
      }
      if (sortBy === "date_asc") {
        return a.date.localeCompare(b.date);
      }
      return b.date.localeCompare(a.date);
    });

    return list;
  }, [monthItems, typeFilter, selectedPillar, searchTerm, sortBy]);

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

  const totalSelectedViews = useMemo(() => {
    return selectedList.reduce((acc, i) => acc + (i.views || 0), 0);
  }, [selectedList]);

  const reportString = useMemo(() => {
    if (selectedList.length === 0) return "";
    return selectedList
      .map((i) => {
        const viewPart = includeViewsInReport && i.views !== undefined ? ` - ${i.views.toLocaleString("vi-VN")} lượt xem` : "";
        return `+ ${i.title} (${i.display_date}${viewPart})`;
      })
      .join("\n");
  }, [selectedList, includeViewsInReport]);

  // Copy to clipboard
  const handleCopy = () => {
    if (!reportString) {
      showToast("Chưa có tin bài nào được chọn.", "warning");
      return;
    }
    navigator.clipboard.writeText(reportString);
    showToast(`Đã sao chép ${selectedList.length} dòng tin bài vào bộ nhớ tạm!`, "success");
  };

  // Export Excel (.xlsx) using ExcelJS
  const handleExportExcel = async () => {
    if (selectedList.length === 0) {
      showToast("Chưa chọn tin bài nào để xuất Excel.", "warning");
      return;
    }

    setIsExportingExcel(true);
    try {
      const { exportNewsListExcel } = await import("@/lib/news-excel-export");
      await exportNewsListExcel(selectedList, exportMonthArg, newsYear);
      showToast(
        `Đã tải xuống file Excel (.xlsx) ${periodLabel} cho ${selectedList.length} tin bài!`,
        "success"
      );
    } catch (err) {
      console.error("Lỗi xuất Excel:", err);
      showToast("Có lỗi xảy ra khi tạo file Excel.", "error");
    } finally {
      setIsExportingExcel(false);
    }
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
      const existingSnap = await getDocs(query(tasksCol, where("status", "in", ["done", "completed"])));
      const existingKeys = new Set(
        existingSnap.docs.map((d) => {
          const data = d.data();
          return `${String(data.endDate || "").slice(0, 10)}::${String(data.title || "").trim().toLowerCase()}`;
        })
      );

      const nowIso = new Date().toISOString();
      const batch = writeBatch(db);
      for (const item of selectedList) {
        const dupKey = `${String(item.date || "").slice(0, 10)}::${item.title.trim().toLowerCase()}`;
        if (existingKeys.has(dupKey)) continue;
        existingKeys.add(dupKey);
        batch.set(doc(tasksCol), {
          title: item.title,
          category: "tin_bai",
          priority: "Quan trọng",
          startDate: item.date,
          endDate: item.date,
          dueDate: item.date,
          location: "Website IUH (iuh.edu.vn)",
          description: `Bài viết xuất bản trên Cổng thông tin IUH: ${item.link}${item.views !== undefined ? ` (${item.views.toLocaleString("vi-VN")} lượt xem)` : ""}. Phân loại: ${item.type_label}. ${item.scenario_name ? `Kịch bản: ${item.scenario_name}` : ""}`.trim(),
          status: "done",
          isRecurring: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        count++;
      }
      if (count > 0) {
        await batch.commit();
        showToast(`Đã nạp ${count} tin bài mới vào Báo cáo tháng (bỏ qua ${selectedList.length - count} tin đã có).`, "success");
      } else {
        showToast("Tất cả tin bài đã chọn đều đã có trong Báo cáo tháng.", "info");
      }
    } catch (err) {
      console.error("Lỗi nạp tin bài:", err);
      showToast("Không thể nạp vào Báo cáo tháng.", "error");
    } finally {
      setIsPushingToTasks(false);
    }
  };

  return (
    <div className="rp-sub-module">
      {/* ── Sub Navigation Bar (Tabs & Action Buttons) ── */}
      <div className="rp-sub-nav">
        <div className="rp-sub-tabs">
          <Link href="/admin/news/" className="rp-btn-action" style={{ textDecoration: "none", marginRight: 6 }}>
            &larr; Tin tức &amp; truyền thông
          </Link>
          <button
            type="button"
            className={`rp-sub-tab ${activeTab === "list" ? "active" : ""}`}
            onClick={() => setActiveTab("list")}
          >
            <span className="rp-sub-tab-title">Danh sách tin bài</span>
            <span className="rp-sub-tab-badge">{selectedList.length}/{monthItems.length}</span>
          </button>
          <button
            type="button"
            className={`rp-sub-tab ${activeTab === "director" ? "active" : ""}`}
            onClick={() => setActiveTab("director")}
          >
            <span className="rp-sub-tab-title">Báo cáo Đặc thù Giám đốc</span>
          </button>
          <button
            type="button"
            className={`rp-sub-tab ${activeTab === "summary" ? "active" : ""}`}
            onClick={() => setActiveTab("summary")}
          >
            <span className="rp-sub-tab-title">Tổng hợp Mục I.1</span>
          </button>
          <button
            type="button"
            className={`rp-sub-tab ${activeTab === "compare" ? "active" : ""}`}
            onClick={() => setActiveTab("compare")}
          >
            <span className="rp-sub-tab-title">So sánh hiệu suất</span>
          </button>
        </div>

        {(activeTab === "list" || activeTab === "summary") && (
          <div className="rp-sub-toolbar-right">
            <button
              type="button"
              className="rp-btn-action rp-btn-copy"
              onClick={handleCopy}
              disabled={selectedList.length === 0}
              title="Sao chép các dòng tin bài vào bộ nhớ tạm"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              <span>Sao chép</span>
            </button>

            <button
              type="button"
              className="rp-btn-action rp-btn-download"
              onClick={handleExportExcel}
              disabled={isExportingExcel || selectedList.length === 0}
              title="Tải danh sách tin bài dạng file Excel (.xlsx)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="8" y1="13" x2="16" y2="13" />
                <line x1="8" y1="17" x2="16" y2="17" />
                <line x1="10" y1="9" x2="8" y2="9" />
              </svg>
              <span>{isExportingExcel ? "Đang xuất..." : "Xuất Excel (.xlsx)"}</span>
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
              <span>{isPushingToTasks ? "Đang nạp..." : "+ Nạp Mục I.1"}</span>
            </button>
          </div>
        )}
      </div>

      {/* ── Sub Toolbar (Date & Category Filters) ── */}
      {(activeTab === "list" || activeTab === "summary") && (
        <div className="rp-sub-toolbar">
          <div className="rp-sub-toolbar-left">
            <div className="rp-select-group">
              <select
                className="rp-select"
                value={periodScope === "year" ? -1 : selMonth}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (val === -1) {
                    setPeriodScope("year");
                  } else {
                    setPeriodScope("month");
                    setSelMonth(val);
                  }
                }}
                aria-label="Chọn tháng hoặc cả năm"
              >
                <option value={-1}>Cả năm (12 tháng)</option>
                {MONTH_LABELS.map((m, idx) => (
                  <option key={idx} value={idx}>{m}</option>
                ))}
              </select>
              <select
                className="rp-select"
                value={selYear}
                onChange={(e) => setSelYear(Number(e.target.value))}
                aria-label="Chọn năm"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>

            {activeTab === "list" && (
              <>
                <div className="rp-toolbar-divider" />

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
              <button
                type="button"
                className={`rp-filter-pill ${typeFilter === "nghien_cuu" ? "active" : ""}`}
                onClick={() => setTypeFilter("nghien_cuu")}
              >
                Nghiên cứu ({monthItems.filter((i) => i.type === "nghien_cuu").length})
              </button>
              <button
                type="button"
                className={`rp-filter-pill ${typeFilter === "hop_tac" ? "active" : ""}`}
                onClick={() => setTypeFilter("hop_tac")}
              >
                Hợp tác ({monthItems.filter((i) => i.type === "hop_tac").length})
              </button>
                </div>
              </>
            )}
          </div>

          <div className="rp-sub-toolbar-right">
            {activeTab === "list" ? (
              <>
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

                <div className="rp-select-group">
                  <select
                    className="rp-select"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                  >
                    <option value="date_desc">Mới nhất</option>
                    <option value="date_asc">Cũ nhất</option>
                    <option value="views_desc">Xem nhiều nhất</option>
                    <option value="views_asc">Xem ít nhất</option>
                  </select>
                </div>

                <input
                  type="text"
                  className="rp-input-search"
                  placeholder="Tìm kiếm tin bài..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </>
            ) : (
              <div className="rp-summary-stats-badge">
                <span>Đã chọn <strong>{selectedList.length}/{monthItems.length}</strong> bài viết</span>
                <span className="rp-divider-dot">&bull;</span>
                <span><strong>{totalSelectedViews.toLocaleString("vi-VN")}</strong> lượt xem</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Main Tab Contents ── */}
      <div className="rp-sub-body">
        {activeTab === "list" && (
          <>
            {/* KPI Summary Cards */}
            <div className="rp-sub-kpi-grid">
              <div className="rp-sub-kpi-card">
                <span className="rp-sub-kpi-label">Tổng bài viết {periodLabel}</span>
                <div className="rp-sub-kpi-val">{monthItems.length}</div>
                <span className="rp-sub-kpi-sub">
                  {monthItems.filter((i) => i.type === "tin_tuc").length} Tin &bull; {monthItems.filter((i) => i.type === "thong_bao").length} TB &bull; {monthItems.filter((i) => i.type === "nghien_cuu").length} NCKH &bull; {monthItems.filter((i) => i.type === "hop_tac").length} Hợp tác
                </span>
              </div>
              <div className="rp-sub-kpi-card">
                <span className="rp-sub-kpi-label">Tổng lượt xem cổng tin</span>
                <div className="rp-sub-kpi-val">{totalMonthViews.toLocaleString("vi-VN")}</div>
                <span className="rp-sub-kpi-sub">
                  Trung bình ~{avgMonthViews.toLocaleString("vi-VN")} lượt / bài
                </span>
              </div>
              <div className="rp-sub-kpi-card">
                <span className="rp-sub-kpi-label">Bài xem nhiều nhất</span>
                <div className="rp-sub-kpi-val rp-sub-kpi-highlight">
                  {topViewedItem ? `${(topViewedItem.views || 0).toLocaleString("vi-VN")} lượt` : "—"}
                </div>
                <span className="rp-sub-kpi-sub rp-sub-kpi-ellipsis" title={topViewedItem?.title || ""}>
                  {topViewedItem?.title || "Chưa có dữ liệu"}
                </span>
              </div>
            </div>

            <div className="rp-card">
              <div className="rp-card-header">
                <div>
                  <h3 className="rp-card-title">Tin bài Website IUH - {periodLabel}</h3>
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
                    Bỏ chọn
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
                  <span>Không có tin bài nào trong {periodLabel} khớp với bộ lọc.</span>
                </div>
              ) : (
                <div className="rp-table-wrapper">
                  <table className="rp-table">
                    <thead>
                      <tr>
                        <th style={{ width: "42px", textAlign: "center" }}>#</th>
                        <th style={{ width: "105px" }}>Ngày đăng</th>
                        <th style={{ width: "105px" }}>Loại tin</th>
                        <th>Tiêu đề bài viết</th>
                        <th style={{ width: "125px", textAlign: "right" }}>Lượt xem</th>
                        <th style={{ width: "180px" }}>Trụ cột phát triển</th>
                        <th style={{ width: "80px", textAlign: "center" }}>Liên kết</th>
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
                            <span className={`rp-tag-type ${
                              item.type === "thong_bao"
                                ? "tag-notify"
                                : item.type === "nghien_cuu"
                                ? "tag-research"
                                : item.type === "hop_tac"
                                ? "tag-coop"
                                : "tag-news"
                            }`}>
                              {item.type_label}
                            </span>
                          </td>
                          <td>
                            <span className="rp-event-title">{item.title}</span>
                            {item.scenario_name && <span className="rp-event-sub">{item.scenario_name}</span>}
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <span className="rp-view-badge" title={`${(item.views || 0).toLocaleString("vi-VN")} lượt xem trên Cổng thông tin IUH`}>
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                <circle cx="12" cy="12" r="3" />
                              </svg>
                              <span>{(item.views || 0).toLocaleString("vi-VN")}</span>
                            </span>
                          </td>
                          <td>
                            <span className="rp-tag-pillar">{item.category || "Chung"}</span>
                          </td>
                          <td style={{ textAlign: "center" }}>
                            <a
                              href={sanitizePublicHttpUrl(item.link) || "#"}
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
          </>
        )}

        {activeTab === "director" && (
          <NewsDirectorReportView
            user={user}
            monthItems={monthItems}
            allItems={allItems}
            selMonth={selMonth}
            setSelMonth={setSelMonth}
            selYear={selYear}
            setSelYear={setSelYear}
            periodScope={periodScope}
            setPeriodScope={setPeriodScope}
            availableYears={availableYears}
            showToast={showToast}
          />
        )}

        {activeTab === "summary" && (
          <div className="rp-card">
            <div className="rp-card-header">
              <div>
                <h3 className="rp-card-title">Văn bản Tổng hợp Tin bài (Mục I.1)</h3>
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
                  <span>Sao chép</span>
                </button>
              </div>
            </div>

            <div className="rp-summary-config-bar">
              <label className="rp-checkbox-label">
                <input
                  type="checkbox"
                  checked={includeViewsInReport}
                  onChange={(e) => setIncludeViewsInReport(e.target.checked)}
                />
                <span>Đính kèm số lượt xem (+ [Tiêu đề] (ngày - X.XXX lượt xem))</span>
              </label>

              <div className="rp-summary-stats-badge">
                <span>Đã chọn <strong>{selectedList.length}</strong> bài</span>
                <span className="rp-divider-dot">&bull;</span>
                <span>Tổng <strong>{totalSelectedViews.toLocaleString("vi-VN")}</strong> lượt xem</span>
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

        {activeTab === "compare" && (
          <NewsComparisonView
            user={user}
            allItems={allItems}
            selMonth={selMonth}
            selYear={selYear}
            showToast={showToast}
          />
        )}
      </div>
    </div>
  );
}
