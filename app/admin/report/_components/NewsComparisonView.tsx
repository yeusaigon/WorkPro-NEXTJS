"use client";

import { useMemo, useState } from "react";
import { addDoc, collection } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";
import { IUHNewsItem } from "./NewsWebsiteReport";

interface NewsComparisonViewProps {
  user: any;
  allItems: IUHNewsItem[];
  selMonth: number; // 0-11
  selYear: number;
  showToast: (message: string, type?: "success" | "error" | "warning" | "info") => void;
}

interface MonthlyMetric {
  key: string; // "YYYY-MM"
  year: number;
  month: number;
  label: string; // "Tháng MM/YYYY"
  shortLabel: string; // "T.MM/YY"
  items: IUHNewsItem[];
  totalArticles: number;
  countNews: number;
  countNotify: number;
  countResearch: number;
  countCoop: number;
  totalViews: number;
  avgViews: number;
  topArticle: IUHNewsItem | null;
  viewsGrowth: number | null; // % vs previous chronologically selected month
  articlesGrowth: number | null;
}

export default function NewsComparisonView({
  user,
  allItems,
  selMonth,
  selYear,
  showToast,
}: NewsComparisonViewProps) {
  const db = useMemo(() => getFirebaseDb(), []);
  const [chartType, setChartType] = useState<"articles" | "views">("articles");
  const [isPushingToTasks, setIsPushingToTasks] = useState(false);

  // 1. Extract all available months present in allItems (sorted descending YYYY-MM)
  const availableMonths = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of allItems) {
      if (!item.date) continue;
      const key = item.date.substring(0, 7); // "YYYY-MM"
      if (/^\d{4}-\d{2}$/.test(key)) {
        map.set(key, (map.get(key) || 0) + 1);
      }
    }
    const sortedKeys = Array.from(map.keys()).sort((a, b) => b.localeCompare(a));
    return sortedKeys.map((key) => {
      const [yStr, mStr] = key.split("-");
      return {
        key,
        year: parseInt(yStr, 10),
        month: parseInt(mStr, 10),
        label: `Tháng ${mStr}/${yStr}`,
        shortLabel: `T${parseInt(mStr, 10)}/${yStr.slice(2)}`,
        count: map.get(key) || 0,
      };
    });
  }, [allItems]);

  // Default selected months: Pick 3 most recent months or current selYear-selMonth and 2 prior
  const [selectedMonthKeys, setSelectedMonthKeys] = useState<string[]>(() => {
    const currKey = `${selYear}-${String(selMonth + 1).padStart(2, "0")}`;
    if (availableMonths.length === 0) return [currKey];

    // Check if currKey exists in availableMonths
    const hasCurr = availableMonths.some((m) => m.key === currKey);
    if (hasCurr) {
      const idx = availableMonths.findIndex((m) => m.key === currKey);
      const slice = availableMonths.slice(idx, idx + 3).map((m) => m.key);
      if (slice.length >= 2) return slice;
    }
    // Fallback to top 3 available
    return availableMonths.slice(0, 3).map((m) => m.key);
  });

  // Toggle month selection
  const handleToggleMonth = (key: string) => {
    setSelectedMonthKeys((prev) => {
      if (prev.includes(key)) {
        return prev.filter((k) => k !== key);
      } else {
        return [...prev, key];
      }
    });
  };

  // Quick preset actions
  const applyPreset = (preset: "last3" | "last6" | "year2026" | "yoy") => {
    if (availableMonths.length === 0) return;

    if (preset === "last3") {
      setSelectedMonthKeys(availableMonths.slice(0, 3).map((m) => m.key));
    } else if (preset === "last6") {
      setSelectedMonthKeys(availableMonths.slice(0, 6).map((m) => m.key));
    } else if (preset === "year2026") {
      const months2026 = availableMonths.filter((m) => m.year === 2026).map((m) => m.key);
      if (months2026.length > 0) {
        setSelectedMonthKeys(months2026);
      } else {
        showToast("Không tìm thấy dữ liệu năm 2026.", "warning");
      }
    } else if (preset === "yoy") {
      // Current month vs same month last year (e.g. 2026-11 vs 2025-11)
      const targetM = String(selMonth + 1).padStart(2, "0");
      const keyThisYear = `${selYear}-${targetM}`;
      const keyLastYear = `${selYear - 1}-${targetM}`;
      const toSelect: string[] = [];
      if (availableMonths.some((m) => m.key === keyThisYear)) toSelect.push(keyThisYear);
      if (availableMonths.some((m) => m.key === keyLastYear)) toSelect.push(keyLastYear);

      if (toSelect.length >= 2) {
        setSelectedMonthKeys(toSelect);
      } else {
        // Fallback: compare top month with 12 months ago or top 2 available
        setSelectedMonthKeys(availableMonths.slice(0, 2).map((m) => m.key));
        showToast(`Đã chọn 2 tháng gần nhất do không đủ dữ liệu so cùng kỳ ${selYear} và ${selYear - 1}.`, "info");
      }
    }
  };

  // 2. Compute metrics for selected months (sorted chronologically ascending for charts & tables)
  const comparisonData = useMemo((): MonthlyMetric[] => {
    const sortedKeys = [...selectedMonthKeys].sort((a, b) => a.localeCompare(b));

    const result: MonthlyMetric[] = [];
    for (let i = 0; i < sortedKeys.length; i++) {
      const key = sortedKeys[i];
      const [yStr, mStr] = key.split("-");
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10);

      const items = allItems.filter((item) => {
        if (!item.date) return false;
        return item.date.startsWith(key);
      });

      let countNews = 0;
      let countNotify = 0;
      let countResearch = 0;
      let countCoop = 0;
      let totalViews = 0;
      let topArticle: IUHNewsItem | null = null;

      for (const item of items) {
        if (item.type === "tin_tuc") countNews++;
        else if (item.type === "thong_bao") countNotify++;
        else if (item.type === "nghien_cuu") countResearch++;
        else if (item.type === "hop_tac") countCoop++;

        const views = item.views || 0;
        totalViews += views;

        if (!topArticle || views > (topArticle.views || 0)) {
          topArticle = item;
        }
      }

      const totalArticles = items.length;
      const avgViews = totalArticles > 0 ? Math.round(totalViews / totalArticles) : 0;

      // Calculate growth vs previous item in sortedKeys
      let viewsGrowth: number | null = null;
      let articlesGrowth: number | null = null;

      if (i > 0) {
        const prev = result[i - 1];
        if (prev.totalViews > 0) {
          viewsGrowth = Math.round(((totalViews - prev.totalViews) / prev.totalViews) * 1000) / 10;
        } else if (totalViews > 0) {
          viewsGrowth = 100;
        }
        if (prev.totalArticles > 0) {
          articlesGrowth = Math.round(((totalArticles - prev.totalArticles) / prev.totalArticles) * 1000) / 10;
        } else if (totalArticles > 0) {
          articlesGrowth = 100;
        }
      }

      result.push({
        key,
        year: y,
        month: m,
        label: `Tháng ${mStr}/${yStr}`,
        shortLabel: `T${m}/${yStr.slice(2)}`,
        items,
        totalArticles,
        countNews,
        countNotify,
        countResearch,
        countCoop,
        totalViews,
        avgViews,
        topArticle,
        viewsGrowth,
        articlesGrowth,
      });
    }

    return result;
  }, [selectedMonthKeys, allItems]);

  // Aggregate Period Metrics
  const aggregateMetrics = useMemo(() => {
    if (comparisonData.length === 0) {
      return {
        totalArticles: 0,
        totalViews: 0,
        avgViews: 0,
        peakMonth: null as MonthlyMetric | null,
        lowestMonth: null as MonthlyMetric | null,
        overallGrowth: null as number | null,
      };
    }

    let totalArticles = 0;
    let totalViews = 0;
    let peakMonth: MonthlyMetric | null = null;
    let lowestMonth: MonthlyMetric | null = null;

    for (const m of comparisonData) {
      totalArticles += m.totalArticles;
      totalViews += m.totalViews;
      if (!peakMonth || m.totalViews > peakMonth.totalViews) {
        peakMonth = m;
      }
      if (!lowestMonth || m.totalViews < lowestMonth.totalViews) {
        lowestMonth = m;
      }
    }

    const avgViews = totalArticles > 0 ? Math.round(totalViews / totalArticles) : 0;

    let overallGrowth: number | null = null;
    if (comparisonData.length >= 2) {
      const first = comparisonData[0];
      const last = comparisonData[comparisonData.length - 1];
      if (first.totalViews > 0) {
        overallGrowth = Math.round(((last.totalViews - first.totalViews) / first.totalViews) * 1000) / 10;
      }
    }

    return {
      totalArticles,
      totalViews,
      avgViews,
      peakMonth,
      lowestMonth,
      overallGrowth,
    };
  }, [comparisonData]);

  // Max values for chart scaling
  const chartMaxArticles = useMemo(() => {
    const max = Math.max(...comparisonData.map((d) => d.totalArticles), 5);
    return Math.ceil(max * 1.15);
  }, [comparisonData]);

  const chartMaxViews = useMemo(() => {
    const max = Math.max(...comparisonData.map((d) => d.totalViews), 1000);
    return Math.ceil(max * 1.15);
  }, [comparisonData]);

  // 3. Generate Analytical Report Text
  const generatedSummaryText = useMemo(() => {
    if (comparisonData.length < 2) return "";

    const firstMonth = comparisonData[0];
    const lastMonth = comparisonData[comparisonData.length - 1];

    let totalNews = 0;
    let totalNotify = 0;
    let totalResearch = 0;
    let totalCoop = 0;

    for (const d of comparisonData) {
      totalNews += d.countNews;
      totalNotify += d.countNotify;
      totalResearch += d.countResearch;
      totalCoop += d.countCoop;
    }

    let text = `BÁO CÁO ĐỐI CHIẾU HIỆU SUẤT TRUYỀN THÔNG WEBSITE IUH\n`;
    text += `Giai đoạn đối chiếu: ${firstMonth.label} – ${lastMonth.label} (${comparisonData.length} kỳ tháng)\n`;
    text += `═══════════════════════════════════════════════════════════════\n\n`;

    text += `1. TỔNG QUAN HIỆU SUẤT GIAI ĐOẠN:\n`;
    text += `+ Tổng sản lượng tin bài xuất bản: ${aggregateMetrics.totalArticles} bài viết\n`;
    text += `  - Tin tức: ${totalNews} bài | Thông báo: ${totalNotify} bài | Nghiên cứu: ${totalResearch} bài | Hợp tác: ${totalCoop} bài\n`;
    text += `+ Tổng lượt xem toàn cổng thông tin: ${aggregateMetrics.totalViews.toLocaleString("vi-VN")} lượt xem\n`;
    text += `+ Lượt xem trung bình: ~${aggregateMetrics.avgViews.toLocaleString("vi-VN")} lượt/bài\n`;
    if (aggregateMetrics.peakMonth) {
      text += `+ Tháng đạt đỉnh lượt xem: ${aggregateMetrics.peakMonth.label} với ${aggregateMetrics.peakMonth.totalViews.toLocaleString("vi-VN")} lượt xem (${aggregateMetrics.peakMonth.totalArticles} bài viết)\n`;
    }
    if (aggregateMetrics.overallGrowth !== null) {
      const sign = aggregateMetrics.overallGrowth >= 0 ? "+" : "";
      text += `+ Biến động lượt xem từ kỳ đầu đến kỳ cuối: ${sign}${aggregateMetrics.overallGrowth}%\n`;
    }
    text += `\n`;

    text += `2. DIỄN BIẾN CHI TIẾT TỪNG THÁNG:\n`;
    comparisonData.forEach((d) => {
      const growthStr = d.viewsGrowth !== null ? ` (Biến động: ${d.viewsGrowth >= 0 ? "+" : ""}${d.viewsGrowth}%)` : " (Kỳ cơ sở)";
      text += `+ ${d.label}: ${d.totalArticles} bài | ${d.totalViews.toLocaleString("vi-VN")} lượt xem | TB ~${d.avgViews.toLocaleString("vi-VN")} lượt/bài${growthStr}\n`;
      text += `  Cơ cấu: ${d.countNews} Tin, ${d.countNotify} TB, ${d.countResearch} NCKH, ${d.countCoop} Hợp tác\n`;
      if (d.topArticle) {
        text += `  Bài viết nổi bật: "${d.topArticle.title}" (${(d.topArticle.views || 0).toLocaleString("vi-VN")} lượt xem)\n`;
      }
    });

    text += `\n═══════════════════════════════════════════════════════════════\n`;
    text += `Nguồn dữ liệu: Cổng thông tin điện tử Trường Đại học Công nghiệp TP.HCM (iuh.edu.vn)`;

    return text;
  }, [comparisonData, aggregateMetrics]);

  // Copy Summary to Clipboard
  const handleCopySummary = () => {
    if (!generatedSummaryText) {
      showToast("Vui lòng chọn ít nhất 2 tháng để sao chép báo cáo đối chiếu.", "warning");
      return;
    }
    navigator.clipboard.writeText(generatedSummaryText);
    showToast(`Đã sao chép báo cáo đối chiếu ${comparisonData.length} tháng vào bộ nhớ tạm!`, "success");
  };

  // Export CSV/Excel File
  const handleExportCSV = () => {
    if (comparisonData.length < 2) {
      showToast("Vui lòng chọn ít nhất 2 tháng để xuất dữ liệu.", "warning");
      return;
    }

    const headers = [
      "Tháng / Năm",
      "Tổng bài viết",
      "Tin tức",
      "Thông báo",
      "Nghiên cứu",
      "Hợp tác",
      "Tổng lượt xem",
      "Lượt xem TB / bài",
      "Tăng trưởng lượt xem (%)",
      "Tăng trưởng bài viết (%)",
      "Bài viết xem nhiều nhất",
      "Lượt xem bài top",
      "Liên kết bài top",
    ];

    const rows = comparisonData.map((d) => [
      `"${d.label}"`,
      d.totalArticles,
      d.countNews,
      d.countNotify,
      d.countResearch,
      d.countCoop,
      d.totalViews,
      d.avgViews,
      d.viewsGrowth !== null ? `"${d.viewsGrowth}%"` : `"Kỳ cơ sở"`,
      d.articlesGrowth !== null ? `"${d.articlesGrowth}%"` : `"Kỳ cơ sở"`,
      `"${(d.topArticle?.title || "").replace(/"/g, '""')}"`,
      d.topArticle?.views || 0,
      `"${d.topArticle?.link || ""}"`,
    ]);

    // UTF-8 BOM to prevent Vietnamese font corruption in Excel
    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const timestamp = new Date().toISOString().slice(0, 10);
    link.setAttribute("href", url);
    link.setAttribute("download", `Bao_cao_so_sanh_hieu_suat_website_IUH_${timestamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast("Đã tải xuống file CSV đối chiếu hiệu suất tin tức!", "success");
  };

  // Push to Personal Monthly Tasks (Section I.1)
  const handlePushToTasks = async () => {
    if (!user) {
      showToast("Vui lòng đăng nhập để lưu vào công việc cá nhân.", "warning");
      return;
    }
    if (comparisonData.length < 2) {
      showToast("Vui lòng chọn ít nhất 2 tháng để nạp vào báo cáo.", "warning");
      return;
    }

    setIsPushingToTasks(true);
    try {
      const tasksCol = collection(db, "users", user.uid, "tasks");
      const first = comparisonData[0];
      const last = comparisonData[comparisonData.length - 1];
      const today = new Date().toISOString().slice(0, 10);

      await addDoc(tasksCol, {
        title: `Báo cáo đối chiếu hiệu suất tin bài Website IUH (${first.shortLabel} – ${last.shortLabel})`,
        category: "tin_bai",
        priority: "Quan trọng",
        startDate: today,
        endDate: today,
        dueDate: today,
        location: "Website IUH (iuh.edu.vn)",
        description: generatedSummaryText,
        status: "done",
        isRecurring: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      showToast(`Đã nạp thành công báo cáo đối chiếu ${comparisonData.length} tháng vào Báo cáo tháng Mục I.1!`, "success");
    } catch (err) {
      console.error("Lỗi nạp báo cáo đối chiếu:", err);
      showToast("Không thể nạp vào Báo cáo tháng.", "error");
    } finally {
      setIsPushingToTasks(false);
    }
  };

  return (
    <div className="rp-compare-container">
      {/* ── Filter & Selection Header ── */}
      <div className="rp-compare-header-card">
        <div className="rp-compare-presets-row">
          <div className="rp-compare-presets-label">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <span>Chọn nhanh mốc so sánh:</span>
          </div>

          <div className="rp-compare-presets-btns">
            <button
              type="button"
              className="rp-compare-preset-btn"
              onClick={() => applyPreset("last3")}
            >
              3 tháng gần nhất
            </button>
            <button
              type="button"
              className="rp-compare-preset-btn"
              onClick={() => applyPreset("last6")}
            >
              6 tháng gần nhất
            </button>
            <button
              type="button"
              className="rp-compare-preset-btn"
              onClick={() => applyPreset("year2026")}
            >
              Năm 2026
            </button>
            <button
              type="button"
              className="rp-compare-preset-btn"
              onClick={() => applyPreset("yoy")}
            >
              So cùng kỳ (YoY)
            </button>
          </div>

          <div className="rp-compare-header-actions">
            <button
              type="button"
              className="rp-btn-action rp-btn-copy"
              onClick={handleCopySummary}
              disabled={comparisonData.length < 2}
              title="Sao chép toàn bộ văn bản đối chiếu vào bộ nhớ tạm"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              <span>Sao chép văn bản</span>
            </button>

            <button
              type="button"
              className="rp-btn-action rp-btn-download"
              onClick={handleExportCSV}
              disabled={comparisonData.length < 2}
              title="Tải bảng đối chiếu dạng file Excel / CSV (UTF-8)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>Tải Excel / CSV</span>
            </button>

            <button
              type="button"
              className="rp-btn-action rp-btn-push"
              onClick={handlePushToTasks}
              disabled={isPushingToTasks || comparisonData.length < 2}
              title="Nạp báo cáo đối chiếu vào Công việc & Báo cáo tháng Mục I.1"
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

        {/* Multi-month Chip Picker */}
        <div className="rp-compare-chip-picker">
          <div className="rp-compare-chip-title">
            <span>Danh sách tháng có dữ liệu:</span>
            <span className="rp-compare-chip-hint">(Chọn ít nhất 2 tháng để đối chiếu, hiện chọn <strong>{selectedMonthKeys.length}</strong> tháng)</span>
          </div>

          <div className="rp-compare-chips-list">
            {availableMonths.map((m) => {
              const isSelected = selectedMonthKeys.includes(m.key);
              return (
                <button
                  key={m.key}
                  type="button"
                  className={`rp-compare-chip ${isSelected ? "selected" : ""}`}
                  onClick={() => handleToggleMonth(m.key)}
                >
                  <span className="rp-compare-chip-indicator" />
                  <span className="rp-compare-chip-label">{m.shortLabel}</span>
                  <span className="rp-compare-chip-badge">{m.count} bài</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Validation Warning if < 2 months ── */}
      {selectedMonthKeys.length < 2 ? (
        <div className="rp-compare-empty-alert">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <div>
            <h4 className="rp-compare-alert-title">Yêu cầu chọn tối thiểu 2 tháng</h4>
            <p className="rp-compare-alert-desc">
              Vui lòng chọn thêm ít nhất một tháng ở danh sách trên hoặc bấm nút <strong>3 tháng gần nhất</strong> để kích hoạt tính toán đối chiếu, vẽ biểu đồ và phân tích lượt xem.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* ── KPI Cards Across Selected Period ── */}
          <div className="rp-sub-kpi-grid">
            <div className="rp-sub-kpi-card">
              <span className="rp-sub-kpi-label">Tổng bài viết ({comparisonData.length} tháng)</span>
              <div className="rp-sub-kpi-val">{aggregateMetrics.totalArticles}</div>
              <span className="rp-sub-kpi-sub">
                Trung bình ~{Math.round(aggregateMetrics.totalArticles / comparisonData.length)} bài / tháng
              </span>
            </div>

            <div className="rp-sub-kpi-card">
              <span className="rp-sub-kpi-label">Tổng lượt xem cổng tin</span>
              <div className="rp-sub-kpi-val rp-sub-kpi-highlight">
                {aggregateMetrics.totalViews.toLocaleString("vi-VN")}
              </div>
              <span className="rp-sub-kpi-sub">
                TB ~{aggregateMetrics.avgViews.toLocaleString("vi-VN")} lượt / bài viết
              </span>
            </div>

            <div className="rp-sub-kpi-card">
              <span className="rp-sub-kpi-label">Tháng đạt đỉnh lượt xem</span>
              <div className="rp-sub-kpi-val">
                {aggregateMetrics.peakMonth ? `${aggregateMetrics.peakMonth.totalViews.toLocaleString("vi-VN")}` : "—"}
              </div>
              <span className="rp-sub-kpi-sub">
                {aggregateMetrics.peakMonth ? `${aggregateMetrics.peakMonth.label} (${aggregateMetrics.peakMonth.totalArticles} bài)` : "Chưa có"}
              </span>
            </div>

            <div className="rp-sub-kpi-card">
              <span className="rp-sub-kpi-label">Xu hướng kỳ cuối so kỳ đầu</span>
              <div className={`rp-sub-kpi-val ${
                aggregateMetrics.overallGrowth !== null && aggregateMetrics.overallGrowth >= 0 ? "rp-trend-up" : "rp-trend-down"
              }`}>
                {aggregateMetrics.overallGrowth !== null ? `${aggregateMetrics.overallGrowth >= 0 ? "+" : ""}${aggregateMetrics.overallGrowth}%` : "—"}
              </div>
              <span className="rp-sub-kpi-sub">
                {comparisonData[0]?.shortLabel} &rarr; {comparisonData[comparisonData.length - 1]?.shortLabel}
              </span>
            </div>
          </div>

          {/* ── Visual Comparison Charts ── */}
          <div className="rp-card">
            <div className="rp-card-header">
              <div>
                <h3 className="rp-card-title">Biểu đồ So sánh Hiệu suất Tin tức qua các Tháng</h3>
                <p className="rp-card-desc">
                  Biểu diễn trực quan sản lượng bài viết phân theo 4 nhóm tin và khối lượng lượt xem trên Website IUH.
                </p>
              </div>

              {/* Chart Switcher */}
              <div className="rp-chart-toggle-group">
                <button
                  type="button"
                  className={`rp-chart-toggle-btn ${chartType === "articles" ? "active" : ""}`}
                  onClick={() => setChartType("articles")}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <line x1="18" y1="20" x2="18" y2="10" />
                    <line x1="12" y1="20" x2="12" y2="4" />
                    <line x1="6" y1="20" x2="6" y2="14" />
                  </svg>
                  <span>Sản lượng bài viết</span>
                </button>
                <button
                  type="button"
                  className={`rp-chart-toggle-btn ${chartType === "views" ? "active" : ""}`}
                  onClick={() => setChartType("views")}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  <span>Lượt xem &amp; Lượt xem TB</span>
                </button>
              </div>
            </div>

            {/* Chart Legend */}
            {chartType === "articles" ? (
              <div className="rp-chart-legend">
                <div className="rp-legend-item">
                  <span className="rp-legend-dot" style={{ background: "#2563eb" }} />
                  <span>Tin tức</span>
                </div>
                <div className="rp-legend-item">
                  <span className="rp-legend-dot" style={{ background: "#d97706" }} />
                  <span>Thông báo</span>
                </div>
                <div className="rp-legend-item">
                  <span className="rp-legend-dot" style={{ background: "#059669" }} />
                  <span>Nghiên cứu</span>
                </div>
                <div className="rp-legend-item">
                  <span className="rp-legend-dot" style={{ background: "#7c3aed" }} />
                  <span>Hợp tác</span>
                </div>
              </div>
            ) : (
              <div className="rp-chart-legend">
                <div className="rp-legend-item">
                  <span className="rp-legend-dot" style={{ background: "#1e40af" }} />
                  <span>Tổng lượt xem tháng</span>
                </div>
                <div className="rp-legend-item">
                  <span className="rp-legend-dot" style={{ background: "#0284c7" }} />
                  <span>Lượt xem TB / bài</span>
                </div>
              </div>
            )}

            {/* Pure Responsive SVG Chart Container */}
            <div className="rp-svg-chart-container">
              {chartType === "articles" ? (
                <div className="rp-bar-chart">
                  {comparisonData.map((d) => {
                    const pct = Math.min(100, Math.max(6, Math.round((d.totalArticles / chartMaxArticles) * 100)));
                    return (
                      <div key={d.key} className="rp-chart-col">
                        <div className="rp-chart-bar-val">{d.totalArticles}</div>
                        <div className="rp-chart-bar-track">
                          <div
                            className="rp-chart-bar-fill rp-bar-stacked"
                            style={{ height: `${pct}%` }}
                            title={`${d.label}: ${d.totalArticles} bài (${d.countNews} Tin, ${d.countNotify} TB, ${d.countResearch} NCKH, ${d.countCoop} Hợp tác)`}
                          >
                            {d.countNews > 0 && (
                              <div
                                style={{ flex: d.countNews, background: "#2563eb" }}
                                title={`Tin tức: ${d.countNews}`}
                              />
                            )}
                            {d.countNotify > 0 && (
                              <div
                                style={{ flex: d.countNotify, background: "#d97706" }}
                                title={`Thông báo: ${d.countNotify}`}
                              />
                            )}
                            {d.countResearch > 0 && (
                              <div
                                style={{ flex: d.countResearch, background: "#059669" }}
                                title={`Nghiên cứu: ${d.countResearch}`}
                              />
                            )}
                            {d.countCoop > 0 && (
                              <div
                                style={{ flex: d.countCoop, background: "#7c3aed" }}
                                title={`Hợp tác: ${d.countCoop}`}
                              />
                            )}
                          </div>
                        </div>
                        <div className="rp-chart-col-label" title={d.label}>
                          {d.shortLabel}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rp-bar-chart">
                  {comparisonData.map((d) => {
                    const viewsPct = Math.min(100, Math.max(6, Math.round((d.totalViews / chartMaxViews) * 100)));
                    const avgPct = Math.min(100, Math.max(4, Math.round(((d.avgViews * 3) / chartMaxViews) * 100)));

                    const formatCompact = (num: number) => {
                      if (num >= 1000000) return (num / 1000000).toFixed(2) + "M";
                      if (num >= 1000) return (num / 1000).toFixed(1) + "k";
                      return num.toString();
                    };

                    return (
                      <div key={d.key} className="rp-chart-col">
                        <div className="rp-chart-bar-val" title={`${d.totalViews.toLocaleString("vi-VN")} lượt`}>
                          {formatCompact(d.totalViews)}
                        </div>
                        <div className="rp-chart-bar-track rp-dual-track">
                          <div
                            className="rp-chart-bar-fill rp-bar-views"
                            style={{ height: `${viewsPct}%`, background: "#1e40af" }}
                            title={`Tổng lượt xem ${d.label}: ${d.totalViews.toLocaleString("vi-VN")}`}
                          />
                          <div
                            className="rp-chart-bar-fill rp-bar-avg"
                            style={{ height: `${avgPct}%`, background: "#0284c7" }}
                            title={`Lượt xem TB / bài: ${d.avgViews.toLocaleString("vi-VN")}`}
                          />
                        </div>
                        <div className="rp-chart-col-label" title={d.label}>
                          {d.shortLabel}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* ── Detailed Matrix Comparison Table ── */}
          <div className="rp-card">
            <div className="rp-card-header">
              <div>
                <h3 className="rp-card-title">Bảng Dữ liệu Đối chiếu Chi tiết</h3>
                <p className="rp-card-desc">
                  Thống kê sản lượng, tỷ lệ tăng trưởng và bài viết dẫn đầu lưu lượng qua từng tháng.
                </p>
              </div>
            </div>

            <div className="rp-table-wrapper">
              <table className="rp-table">
                <thead>
                  <tr>
                    <th style={{ width: "125px" }}>Tháng / Năm</th>
                    <th style={{ width: "95px", textAlign: "right" }}>Tổng bài</th>
                    <th style={{ width: "200px" }}>Cơ cấu xuất bản</th>
                    <th style={{ width: "135px", textAlign: "right" }}>Tổng lượt xem</th>
                    <th style={{ width: "130px", textAlign: "right" }}>Lượt xem TB</th>
                    <th style={{ width: "120px", textAlign: "center" }}>Tăng trưởng</th>
                    <th>Bài xem nhiều nhất tháng</th>
                    <th style={{ width: "70px", textAlign: "center" }}>Xem</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonData.map((d) => (
                    <tr key={d.key}>
                      <td>
                        <span className="rp-tag-date font-bold">{d.label}</span>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <span className="font-semibold text-slate-800">{d.totalArticles} bài</span>
                      </td>
                      <td>
                        <div className="rp-compare-type-breakdown">
                          <span className="rp-type-pill pill-news" title="Tin tức">{d.countNews} Tin</span>
                          <span className="rp-type-pill pill-notify" title="Thông báo">{d.countNotify} TB</span>
                          <span className="rp-type-pill pill-research" title="Nghiên cứu">{d.countResearch} NCKH</span>
                          <span className="rp-type-pill pill-coop" title="Hợp tác">{d.countCoop} HT</span>
                        </div>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <span className="rp-view-badge" title={`${d.totalViews.toLocaleString("vi-VN")} lượt xem`}>
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                          <span>{d.totalViews.toLocaleString("vi-VN")}</span>
                        </span>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <span className="text-slate-700 font-medium">
                          ~{d.avgViews.toLocaleString("vi-VN")}
                        </span>
                      </td>
                      <td style={{ textAlign: "center" }}>
                        {d.viewsGrowth !== null ? (
                          <span className={`rp-growth-badge ${d.viewsGrowth >= 0 ? "growth-up" : "growth-down"}`}>
                            {d.viewsGrowth >= 0 ? `+${d.viewsGrowth}%` : `${d.viewsGrowth}%`}
                          </span>
                        ) : (
                          <span className="rp-growth-badge growth-base">Gốc</span>
                        )}
                      </td>
                      <td>
                        {d.topArticle ? (
                          <div className="rp-compare-top-article">
                            <span className="rp-event-title" title={d.topArticle.title}>
                              {d.topArticle.title}
                            </span>
                            <span className="rp-compare-top-views">
                              ({(d.topArticle.views || 0).toLocaleString("vi-VN")} lượt)
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Chưa có bài viết</span>
                        )}
                      </td>
                      <td style={{ textAlign: "center" }}>
                        {d.topArticle?.link ? (
                          <a
                            href={d.topArticle.link}
                            target="_blank"
                            rel="noreferrer"
                            className="rp-link-btn"
                            title="Mở bài viết xem nhiều nhất trên website IUH"
                          >
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                              <polyline points="15 3 21 3 21 9" />
                              <line x1="10" y1="14" x2="21" y2="3" />
                            </svg>
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* ── Generated Summary Text Preview ── */}
          <div className="rp-card">
            <div className="rp-card-header">
              <div>
                <h3 className="rp-card-title">Đoạn văn Tổng hợp Phân tích Hiệu suất</h3>
                <p className="rp-card-desc">
                  Nội dung tự động tổng hợp để đưa vào Báo cáo giao ban, Báo cáo tháng hoặc lưu trữ công việc cá nhân.
                </p>
              </div>
              <div className="rp-card-actions">
                <button
                  type="button"
                  className="rp-btn-sm rp-btn-primary"
                  onClick={handleCopySummary}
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
              rows={10}
              value={generatedSummaryText}
              readOnly
              placeholder="Đang phân tích dữ liệu đối chiếu..."
            />
          </div>
        </>
      )}
    </div>
  );
}
