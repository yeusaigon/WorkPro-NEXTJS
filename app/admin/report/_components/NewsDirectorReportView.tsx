"use client";

import { useMemo, useState } from "react";
import { IUHNewsItem } from "./NewsWebsiteReport";
import { sanitizePublicHttpUrl } from "@/lib/event-booking-constants";
import type { NewsItemExcel } from "@/lib/news-excel-export";

interface NewsDirectorReportViewProps {
  user: any;
  monthItems: IUHNewsItem[];
  allItems: IUHNewsItem[];
  selMonth: number; // 0-11
  setSelMonth?: (m: number) => void;
  selYear: number;
  setSelYear?: (y: number) => void;
  periodScope?: "month" | "year";
  setPeriodScope?: (s: "month" | "year") => void;
  availableYears?: number[];
  showToast: (message: string, type?: "success" | "error" | "warning" | "info") => void;
}

const MONTH_OPTIONS = [
  "Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6",
  "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12"
];

export default function NewsDirectorReportView({
  user,
  monthItems,
  allItems,
  selMonth,
  setSelMonth,
  selYear,
  setSelYear,
  periodScope = "month",
  setPeriodScope,
  availableYears = [2024, 2025, 2026, 2027],
  showToast,
}: NewsDirectorReportViewProps) {
  const isFullYear = periodScope === "year";
  const currentMonth = selMonth + 1;
  const currentYear = selYear;
  const exportMonthArg = isFullYear ? 0 : currentMonth;
  const periodTitleText = isFullYear
    ? `Năm ${currentYear}`
    : `Tháng ${currentMonth}/${currentYear}`;

  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [showPrintPreview, setShowPrintPreview] = useState(false);

  // Previous period items for MoM or YoY comparison
  const prevMonthItems = useMemo(() => {
    if (isFullYear) {
      const prevYearPrefix = `${selYear - 1}-`;
      return allItems.filter((i) => i.date && i.date.startsWith(prevYearPrefix));
    }
    const prevM = selMonth === 0 ? 12 : selMonth;
    const prevY = selMonth === 0 ? selYear - 1 : selYear;
    const prevKey = `${prevY}-${String(prevM).padStart(2, "0")}`;
    return allItems.filter((i) => i.date && i.date.startsWith(prevKey));
  }, [allItems, selMonth, selYear, isFullYear]);

  // Macro Metrics
  const totalArticles = monthItems.length;
  const totalViews = useMemo(() => {
    return monthItems.reduce((sum, it) => sum + (it.views || 0), 0);
  }, [monthItems]);

  const avgViews = totalArticles > 0 ? Math.round(totalViews / totalArticles) : 0;

  const prevTotalViews = useMemo(() => {
    return prevMonthItems.reduce((sum, it) => sum + (it.views || 0), 0);
  }, [prevMonthItems]);

  const viewsGrowth = useMemo(() => {
    if (prevTotalViews === 0) return null;
    return Math.round(((totalViews - prevTotalViews) / prevTotalViews) * 1000) / 10;
  }, [totalViews, prevTotalViews]);

  // 4 Content Channels
  const channelStats = useMemo(() => {
    const news = monthItems.filter((i) => i.type === "tin_tuc");
    const notify = monthItems.filter((i) => i.type === "thong_bao");
    const research = monthItems.filter((i) => i.type === "nghien_cuu");
    const coop = monthItems.filter((i) => i.type === "hop_tac");

    const getViews = (arr: IUHNewsItem[]) => arr.reduce((s, i) => s + (i.views || 0), 0);

    return [
      {
        key: "tin_tuc",
        name: "Tin tức Hoạt động Nhà trường",
        shortName: "Tin tức",
        count: news.length,
        pctCount: totalArticles > 0 ? Math.round((news.length / totalArticles) * 100) : 0,
        views: getViews(news),
        pctViews: totalViews > 0 ? Math.round((getViews(news) / totalViews) * 100) : 0,
        avg: news.length > 0 ? Math.round(getViews(news) / news.length) : 0,
        color: "#2563EB",
      },
      {
        key: "thong_bao",
        name: "Thông báo Chỉ đạo & Quyền lợi SV",
        shortName: "Thông báo",
        count: notify.length,
        pctCount: totalArticles > 0 ? Math.round((notify.length / totalArticles) * 100) : 0,
        views: getViews(notify),
        pctViews: totalViews > 0 ? Math.round((getViews(notify) / totalViews) * 100) : 0,
        avg: notify.length > 0 ? Math.round(getViews(notify) / notify.length) : 0,
        color: "#D97706",
      },
      {
        key: "nghien_cuu",
        name: "Nghiên cứu Khoa học & ĐMST",
        shortName: "Nghiên cứu",
        count: research.length,
        pctCount: totalArticles > 0 ? Math.round((research.length / totalArticles) * 100) : 0,
        views: getViews(research),
        pctViews: totalViews > 0 ? Math.round((getViews(research) / totalViews) * 100) : 0,
        avg: research.length > 0 ? Math.round(getViews(research) / research.length) : 0,
        color: "#7C3AED",
      },
      {
        key: "hop_tac",
        name: "Hợp tác Doanh nghiệp & Đối ngoại",
        shortName: "Hợp tác",
        count: coop.length,
        pctCount: totalArticles > 0 ? Math.round((coop.length / totalArticles) * 100) : 0,
        views: getViews(coop),
        pctViews: totalViews > 0 ? Math.round((getViews(coop) / totalViews) * 100) : 0,
        avg: coop.length > 0 ? Math.round(getViews(coop) / coop.length) : 0,
        color: "#059669",
      },
    ];
  }, [monthItems, totalArticles, totalViews]);

  // 10 Strategic Pillars Breakdown
  const pillarStats = useMemo(() => {
    const map = new Map<string, { count: number; views: number }>();
    monthItems.forEach((it) => {
      const p = it.category || "Chưa phân loại";
      const curr = map.get(p) || { count: 0, views: 0 };
      curr.count += 1;
      curr.views += it.views || 0;
      map.set(p, curr);
    });

    return Array.from(map.entries())
      .map(([pillar, stat]) => ({
        pillar,
        count: stat.count,
        pctCount: totalArticles > 0 ? Math.round((stat.count / totalArticles) * 100) : 0,
        views: stat.views,
        pctViews: totalViews > 0 ? Math.round((stat.views / totalViews) * 100) : 0,
        avg: stat.count > 0 ? Math.round(stat.views / stat.count) : 0,
      }))
      .sort((a, b) => b.views - a.views);
  }, [monthItems, totalArticles, totalViews]);

  // Top 5 Viral Stories
  const topStories = useMemo(() => {
    return [...monthItems]
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 5);
  }, [monthItems]);

  const viralCount = useMemo(() => {
    return monthItems.filter((i) => (i.views || 0) >= 3000).length;
  }, [monthItems]);

  const viralPct = totalArticles > 0 ? Math.round((viralCount / totalArticles) * 100) : 0;

  // Weekly Distribution
  const weeklyStats = useMemo(() => {
    const weeks = [
      { label: "Tuần 1 (1–7)", count: 0, views: 0 },
      { label: "Tuần 2 (8–14)", count: 0, views: 0 },
      { label: "Tuần 3 (15–21)", count: 0, views: 0 },
      { label: "Tuần 4 (22–31)", count: 0, views: 0 },
    ];
    monthItems.forEach((item) => {
      if (!item.date) return;
      const day = parseInt(item.date.split("-")[2], 10);
      if (day <= 7) {
        weeks[0].count++;
        weeks[0].views += item.views || 0;
      } else if (day <= 14) {
        weeks[1].count++;
        weeks[1].views += item.views || 0;
      } else if (day <= 21) {
        weeks[2].count++;
        weeks[2].views += item.views || 0;
      } else {
        weeks[3].count++;
        weeks[3].views += item.views || 0;
      }
    });
    return weeks;
  }, [monthItems]);

  // Max values for chart scales
  const maxPillarViews = useMemo(() => {
    return Math.max(...pillarStats.map((p) => p.views), 1);
  }, [pillarStats]);

  const maxWeeklyViews = useMemo(() => {
    return Math.max(...weeklyStats.map((w) => w.views), 1);
  }, [weeklyStats]);

  const peakWeek = useMemo(() => {
    return [...weeklyStats].sort((a, b) => b.views - a.views)[0] || null;
  }, [weeklyStats]);

  // Executive Director Summary Text
  const executiveSummaryText = useMemo(() => {
    const leaderPillar = pillarStats[0]?.pillar || "Chung";
    const topStory = topStories[0];
    const compareSuffix = isFullYear ? `năm ${currentYear - 1}` : "tháng trước";
    return `BÁO CÁO ĐẶC THÙ GIÁM ĐỐC TRUYỀN THÔNG - WEBSITE IUH ${periodTitleText.toUpperCase()}
────────────────────────────────────────────────────────────────
1. QUY MÔ & TĂNG TRƯỞNG LƯU LƯỢNG:
- Tổng sản lượng xuất bản: ${totalArticles} bài viết (bình quân ${(totalArticles / (isFullYear ? 12 : 4)).toFixed(1)} bài/${isFullYear ? "tháng" : "tuần"}).
- Tổng lượt xem toàn cổng tin: ${totalViews.toLocaleString("vi-VN")} lượt${viewsGrowth !== null ? ` (${viewsGrowth >= 0 ? "+" : ""}${viewsGrowth}% so với ${compareSuffix})` : ""}.
- Lượt xem trung bình: ${avgViews.toLocaleString("vi-VN")} lượt/bài.
- Tỷ lệ bài viết lan tỏa cao (> 3.000 lượt): ${viralCount}/${totalArticles} bài (${viralPct}%).

2. CƠ CẤU 4 KÊNH TÁC NGHIỆP:
${channelStats.map((c) => `- ${c.name}: ${c.count} bài (${c.pctCount}%) | ${c.views.toLocaleString("vi-VN")} lượt xem | TB ${c.avg.toLocaleString("vi-VN")}/bài`).join("\n")}

3. TRỤ CỘT DẪN DẮT THƯƠNG HIỆU:
- Dẫn đầu lưu lượng: ${leaderPillar} (${pillarStats[0]?.views.toLocaleString("vi-VN")} lượt xem).
- Bài viết có sức lan tỏa lớn nhất: "${topStory?.title || "—"}" (${(topStory?.views || 0).toLocaleString("vi-VN")} lượt xem).

4. ĐỊNH HƯỚNG CHIẾN LƯỢC KỲ TỚI:
- Tăng cường tuyến bài NCKH ứng dụng và Chuyển đổi số.
- Tối ưu hóa tiêu đề chuẩn SEO Cổng thông tin và đa phương tiện hóa hình ảnh.
- Phối hợp chặt chẽ với 18 Khoa/Viện tiếp nhận tin bài sớm trước 48 giờ.
Nguồn: Trung tâm Thông tin và Truyền thông (ICC IUH) - iuh.edu.vn`;
  }, [periodTitleText, currentYear, isFullYear, totalArticles, totalViews, viewsGrowth, avgViews, viralCount, viralPct, channelStats, pillarStats, topStories]);

  // Action: Export Word (.docx)
  const handleExportDocx = async () => {
    if (monthItems.length === 0) {
      showToast("Không có dữ liệu bài viết trong kỳ này.", "warning");
      return;
    }
    setIsExportingDocx(true);
    try {
      const { exportDirectorSpecializedReportDocx } = await import("@/lib/news-specialized-report-docx");
      await exportDirectorSpecializedReportDocx({
        month: exportMonthArg,
        year: currentYear,
        directorName: user?.displayName || "Phan Minh Trí",
        items: monthItems,
        prevMonthItems,
      });
      showToast(`Đã tải xuống file Word Báo cáo Đặc thù Giám đốc (${periodTitleText})!`, "success");
    } catch (err) {
      console.error("Lỗi xuất Word:", err);
      showToast("Không thể tạo file Word Báo cáo Đặc thù.", "error");
    } finally {
      setIsExportingDocx(false);
    }
  };

  // Action: Export Excel (.xlsx)
  const handleExportExcel = async () => {
    if (monthItems.length === 0) {
      showToast("Không có dữ liệu bài viết trong kỳ này.", "warning");
      return;
    }
    setIsExportingExcel(true);
    try {
      const { exportDirectorExecutiveExcel } = await import("@/lib/news-excel-export");
      await exportDirectorExecutiveExcel(
        monthItems as NewsItemExcel[],
        exportMonthArg,
        currentYear,
        prevMonthItems as NewsItemExcel[]
      );
      showToast(`Đã tải xuống file Excel Báo cáo Chuyên sâu (${periodTitleText})!`, "success");
    } catch (err) {
      console.error("Lỗi xuất Excel:", err);
      showToast("Không thể tạo file Excel Báo cáo Chuyên sâu.", "error");
    } finally {
      setIsExportingExcel(false);
    }
  };

  // Action: Copy Summary
  const handleCopySummary = () => {
    navigator.clipboard.writeText(executiveSummaryText);
    showToast("Đã sao chép Báo cáo Đặc thù Giám đốc Truyền thông vào bộ nhớ tạm!", "success");
  };

  // Action: Print Report
  const handlePrint = () => {
    setShowPrintPreview(true);
    setTimeout(() => {
      window.print();
    }, 300);
  };

  return (
    <div className="rp-director-view">
      {/* ── Toolbar Điều hành ── */}
      <div className="rp-director-toolbar">
        <div className="rp-director-title-box">
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <div className="rp-director-badge">GIÁM ĐỐC TRUYỀN THÔNG</div>
            {setSelMonth && setSelYear && (
              <div className="rp-select-group">
                <select
                  className="rp-select"
                  value={isFullYear ? -1 : selMonth}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (val === -1) {
                      setPeriodScope?.("year");
                    } else {
                      setPeriodScope?.("month");
                      setSelMonth(val);
                    }
                  }}
                  aria-label="Chọn tháng hoặc cả năm"
                >
                  {setPeriodScope && <option value={-1}>Cả năm (12 tháng)</option>}
                  {MONTH_OPTIONS.map((m, idx) => (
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
            )}
          </div>
          <h2 className="rp-director-heading">
            Báo cáo Đặc thù Cổng thông tin IUH • {periodTitleText}
          </h2>
        </div>

        <div className="rp-director-actions">
          <button
            type="button"
            className="rp-btn-action rp-btn-docx"
            onClick={handleExportDocx}
            disabled={isExportingDocx || monthItems.length === 0}
            title="Tải văn bản Báo cáo Đặc thù Giám đốc định dạng Word (.docx) chuẩn Nghị định 30"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
              <polyline points="10 9 9 9 8 9" />
            </svg>
            <span>{isExportingDocx ? "Đang xuất..." : "Xuất Word (.docx)"}</span>
          </button>

          <button
            type="button"
            className="rp-btn-action rp-btn-download"
            onClick={handleExportExcel}
            disabled={isExportingExcel || monthItems.length === 0}
            title="Tải Dashboard Bảng tính Điều hành đa Sheet (.xlsx) chuẩn ExcelJS"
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
            className="rp-btn-action rp-btn-copy"
            onClick={handleCopySummary}
            title="Sao chép toàn bộ bản tóm tắt nhận định điều hành"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            <span>Sao chép Đánh giá</span>
          </button>

          <button
            type="button"
            className="rp-btn-action rp-btn-print"
            onClick={handlePrint}
            title="Xem trước và in ấn bản A4 chuẩn thể thức hành chính"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <polyline points="6 9 6 2 18 2 18 9" />
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="8" />
            </svg>
            <span>In / PDF A4</span>
          </button>
        </div>
      </div>

      {/* ── 4 Thẻ KPI Điều hành Trọng yếu ── */}
      <div className="rp-director-kpi-grid">
        <div className="rp-director-kpi-card">
          <div className="rp-director-kpi-header">
            <span className="rp-director-kpi-label">TỔNG LƯỢT XEM CỔNG TIN</span>
            {viewsGrowth !== null && (
              <span className={`rp-director-growth-pill ${viewsGrowth >= 0 ? "positive" : "negative"}`}>
                {viewsGrowth >= 0 ? "↑ +" : "↓ "}{viewsGrowth}% {isFullYear ? "YoY" : "MoM"}
              </span>
            )}
          </div>
          <div className="rp-director-kpi-value text-blue">
            {totalViews.toLocaleString("vi-VN")}
          </div>
          <div className="rp-director-kpi-footer">
            Tin: {(channelStats[0]?.views || 0).toLocaleString("vi-VN")} • TB: {(channelStats[1]?.views || 0).toLocaleString("vi-VN")} • NCKH: {(channelStats[2]?.views || 0).toLocaleString("vi-VN")} • Hợp tác: {(channelStats[3]?.views || 0).toLocaleString("vi-VN")}
          </div>
        </div>

        <div className="rp-director-kpi-card">
          <div className="rp-director-kpi-header">
            <span className="rp-director-kpi-label">SẢN LƯỢNG XUẤT BẢN</span>
            <span className="rp-director-kpi-badge">
              ~{(totalArticles / (isFullYear ? 12 : 4)).toFixed(1)} bài/{isFullYear ? "tháng" : "tuần"}
            </span>
          </div>
          <div className="rp-director-kpi-value">
            {totalArticles} <span className="rp-kpi-unit">bài</span>
          </div>
          <div className="rp-director-kpi-footer">
            {channelStats[0]?.count} Tin • {channelStats[1]?.count} TB • {channelStats[2]?.count} NCKH • {channelStats[3]?.count} Hợp tác
          </div>
        </div>

        <div className="rp-director-kpi-card">
          <div className="rp-director-kpi-header">
            <span className="rp-director-kpi-label">HIỆU SUẤT LAN TỎA TB</span>
            <span className={`rp-director-status-pill ${avgViews >= 5000 ? "status-success" : "status-normal"}`}>
              {avgViews >= 5000 ? "Sức hút vượt trội" : "Đạt chuẩn"}
            </span>
          </div>
          <div className="rp-director-kpi-value">
            {avgViews.toLocaleString("vi-VN")} <span className="rp-kpi-unit">lượt/bài</span>
          </div>
          <div className="rp-director-kpi-footer">
            {periodTitleText}: {totalArticles} bài
          </div>
        </div>

        <div className="rp-director-kpi-card">
          <div className="rp-director-kpi-header">
            <span className="rp-director-kpi-label">BÀI VIẾT ĐỘT PHÁ (&gt; 3.000 LƯỢT)</span>
            <span className="rp-director-kpi-badge">{viralPct}% tổng tin</span>
          </div>
          <div className="rp-director-kpi-value text-emerald">
            {viralCount} <span className="rp-kpi-unit">/ {totalArticles} bài</span>
          </div>
          <div className="rp-director-kpi-footer">
            Bài xem nhiều nhất: {(topStories[0]?.views || 0).toLocaleString("vi-VN")} lượt
          </div>
        </div>
      </div>

      {/* ── Bố cục Biểu đồ Phân tích Chiến lược ── */}
      <div className="rp-director-charts-grid">
        {/* Biểu đồ 1: Cơ cấu 4 Kênh Nội dung */}
        <div className="rp-director-chart-card">
          <div className="rp-chart-card-header">
            <h3 className="rp-chart-card-title">Cơ cấu & Lưu lượng 4 Kênh Tác nghiệp</h3>
          </div>

          <div className="rp-channel-bars-list">
            {channelStats.map((c) => (
              <div key={c.key} className="rp-channel-bar-item">
                <div className="rp-channel-bar-meta">
                  <div className="rp-channel-name-box">
                    <span className="rp-channel-color-dot" style={{ backgroundColor: c.color }} />
                    <span className="rp-channel-name">{c.name}</span>
                  </div>
                  <div className="rp-channel-stats">
                    <span className="rp-channel-count">{c.count} bài ({c.pctCount}%)</span>
                    <span className="rp-channel-divider">•</span>
                    <span className="rp-channel-views"><strong>{c.views.toLocaleString("vi-VN")}</strong> lượt</span>
                    <span className="rp-channel-avg">(TB: {c.avg.toLocaleString("vi-VN")})</span>
                  </div>
                </div>

                <div className="rp-channel-progress-track">
                  <div
                    className="rp-channel-progress-fill"
                    style={{
                      width: `${c.pctViews}%`,
                      backgroundColor: c.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Dải tiến trình gộp trực quan */}
          <div className="rp-combined-progress-box">
            <div className="rp-combined-progress-track">
              {channelStats.map((c) => (
                <div
                  key={c.key}
                  className="rp-combined-segment"
                  style={{
                    width: `${c.pctViews}%`,
                    backgroundColor: c.color,
                  }}
                  title={`${c.shortName}: ${c.views.toLocaleString("vi-VN")} lượt (${c.pctViews}%)`}
                />
              ))}
            </div>
            <div className="rp-combined-legend">
              {channelStats.map((c) => (
                <div key={c.key} className="rp-legend-pill">
                  <span className="rp-legend-dot" style={{ backgroundColor: c.color }} />
                  <span>{c.shortName}: {c.pctViews}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Biểu đồ 2: Phân bổ Lưu lượng theo Tuần trong Tháng */}
        <div className="rp-director-chart-card">
          <div className="rp-chart-card-header">
            <h3 className="rp-chart-card-title">Tiến độ Đăng tải & Lưu lượng theo Tuần</h3>
          </div>

          <div className="rp-weekly-columns-container">
            {weeklyStats.map((w, idx) => {
              const heightPct = maxWeeklyViews > 0 ? Math.round((w.views / maxWeeklyViews) * 100) : 0;
              return (
                <div key={idx} className="rp-weekly-col-item">
                  <div className="rp-weekly-views-val">{w.views.toLocaleString("vi-VN")}</div>
                  <div className="rp-weekly-bar-slot">
                    <div
                      className="rp-weekly-bar-fill"
                      style={{ height: `${Math.max(heightPct, 8)}%` }}
                      title={`${w.label}: ${w.count} bài viết, ${w.views.toLocaleString("vi-VN")} lượt xem`}
                    />
                  </div>
                  <div className="rp-weekly-col-label">{w.label}</div>
                  <div className="rp-weekly-count-tag">{w.count} bài</div>
                </div>
              );
            })}
          </div>

          {peakWeek && peakWeek.views > 0 && (
            <div className="rp-chart-note-box">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
              <span>
                Cao điểm lưu lượng rơi vào <strong>{peakWeek.label}</strong> với {peakWeek.count} bài ({peakWeek.views.toLocaleString("vi-VN")} lượt xem).
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ── Bảng Xếp hạng 10 Trụ cột Phát triển Chiến lược IUH ── */}
      <div className="rp-director-section-card">
        <div className="rp-section-header">
          <h3 className="rp-section-title">Ma trận Tác động theo 10 Trụ cột Chiến lược</h3>
          <span className="rp-section-badge">{pillarStats.length} Trụ cột ghi nhận tin bài</span>
        </div>

        <div className="rp-pillar-matrix-table-wrap">
          <table className="rp-pillar-table">
            <thead>
              <tr>
                <th style={{ width: "48px", textAlign: "center" }}>Hạng</th>
                <th>Trụ cột Phát triển Chiến lược</th>
                <th style={{ width: "90px", textAlign: "center" }}>Số bài</th>
                <th style={{ width: "90px", textAlign: "center" }}>Tỷ lệ bài</th>
                <th style={{ width: "130px", textAlign: "right" }}>Tổng lượt xem</th>
                <th style={{ width: "120px", textAlign: "right" }}>TB / Bài</th>
                <th style={{ width: "200px" }}>Phổ độ Lan tỏa</th>
                <th style={{ width: "150px", textAlign: "center" }}>Đánh giá Giám đốc</th>
              </tr>
            </thead>
            <tbody>
              {pillarStats.map((p, idx) => {
                const widthPct = Math.round((p.views / maxPillarViews) * 100);
                const isLeader = idx === 0;
                const statusTag =
                  p.views >= 30000
                    ? { label: "Dẫn dắt thương hiệu", cls: "tag-leader" }
                    : p.count >= 4
                    ? { label: "Độ phủ tích cực", cls: "tag-active" }
                    : p.count >= 1
                    ? { label: "Duy trì ổn định", cls: "tag-stable" }
                    : { label: "Cần tăng cường", cls: "tag-warning" };

                return (
                  <tr key={p.pillar} className={isLeader ? "row-highlight" : ""}>
                    <td style={{ textAlign: "center", fontWeight: 700 }}>
                      <span className={`rp-rank-circle ${idx < 3 ? `rank-${idx + 1}` : ""}`}>
                        {idx + 1}
                      </span>
                    </td>
                    <td>
                      <div className="rp-pillar-title-cell">
                        <span className="rp-pillar-name">{p.pillar}</span>
                      </div>
                    </td>
                    <td style={{ textAlign: "center", fontWeight: 600 }}>{p.count}</td>
                    <td style={{ textAlign: "center", color: "#64748B" }}>{p.pctCount}%</td>
                    <td style={{ textAlign: "right", fontWeight: 700, color: "#1E3A8A" }}>
                      {p.views.toLocaleString("vi-VN")}
                    </td>
                    <td style={{ textAlign: "right", color: "#334155" }}>
                      {p.avg.toLocaleString("vi-VN")}
                    </td>
                    <td>
                      <div className="rp-pillar-bar-wrap">
                        <div
                          className="rp-pillar-bar-fill"
                          style={{
                            width: `${Math.max(widthPct, 4)}%`,
                            backgroundColor: idx === 0 ? "#1E3A8A" : idx === 1 ? "#2563EB" : idx === 2 ? "#3B82F6" : "#94A3B8",
                          }}
                        />
                        <span className="rp-pillar-bar-pct">{p.pctViews}%</span>
                      </div>
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <span className={`rp-status-tag ${statusTag.cls}`}>
                        {statusTag.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Top 5 Bài viết Xuất sắc nhất Tháng ── */}
      <div className="rp-director-section-card">
        <div className="rp-section-header">
          <h3 className="rp-section-title">Top 5 Bài viết có Sức Lan tỏa Mạnh mẽ nhất Kỳ</h3>
          <span className="rp-viral-badge">Tiêu chuẩn &gt; 3.000 lượt xem</span>
        </div>

        <div className="rp-top-stories-grid">
          {topStories.map((story, idx) => (
            <div key={story.id} className="rp-top-story-card">
              <div className="rp-top-story-rank">#{idx + 1}</div>
              <div className="rp-top-story-content">
                <div className="rp-top-story-meta">
                  <span className={`rp-tag-type tag-${story.type}`}>{story.type_label}</span>
                  <span className="rp-meta-date">{story.display_date}</span>
                  <span className="rp-meta-category">{story.category || "Chung"}</span>
                </div>
                <h4 className="rp-top-story-title">
                  <a href={sanitizePublicHttpUrl(story.link) || "#"} target="_blank" rel="noopener noreferrer">
                    {story.title}
                  </a>
                </h4>
                <div className="rp-top-story-footer">
                  <span className="rp-story-views-pill">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                    <span>{(story.views || 0).toLocaleString("vi-VN")} lượt xem</span>
                  </span>
                  <a
                    href={sanitizePublicHttpUrl(story.link) || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rp-story-link-btn"
                    title="Mở bài viết trên Cổng thông tin IUH"
                  >
                    <span>Xem bài</span>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                      <polyline points="15 3 21 3 21 9" />
                      <line x1="10" y1="14" x2="21" y2="3" />
                    </svg>
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Bản Nhận định & Chỉ đạo Chiến lược Giám đốc Truyền thông ── */}
      <div className="rp-director-directives-grid">
        <div className="rp-directive-card card-strengths">
          <div className="rp-directive-header">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            <h4 className="rp-directive-title">3 Điểm Sáng Nổi Bật</h4>
          </div>
          <ul className="rp-directive-list">
            <li>
              <strong>Đột phá mảng Hợp tác & NCKH:</strong> Lưu lượng tiếp cận tăng mạnh, khẳng định uy tín đào tạo gắn liền thực tiễn doanh nghiệp.
            </li>
            <li>
              <strong>Tốc độ phát hành tin tức chuẩn xác:</strong> 100% sự kiện lớn của Trường được cập nhật bài viết chất lượng trong vòng 24 giờ.
            </li>
            <li>
              <strong>Sức hút của tuyến bài chính sách sinh viên:</strong> Các thông báo bảo hiểm y tế và học vụ đạt lưu lượng vượt mốc 3.000 lượt.
            </li>
          </ul>
        </div>

        <div className="rp-directive-card card-bottlenecks">
          <div className="rp-directive-header">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <h4 className="rp-directive-title">2 Điểm Nghẽn Cần Khắc Phục</h4>
          </div>
          <ul className="rp-directive-list">
            <li>
              <strong>Mảng Chuyển đổi số & Cơ sở vật chất:</strong> Số lượng bài viết còn mỏng so với quy mô đầu tư hạ tầng hiện đại của Trường.
            </li>
            <li>
              <strong>Nhịp độ xuất bản chưa đều:</strong> Mật độ tin bài dồn nhiều vào cuối tuần, cần san sẻ lịch phát hành vào đầu tuần.
            </li>
          </ul>
        </div>

        <div className="rp-directive-card card-actions">
          <div className="rp-directive-header">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
            <h4 className="rp-directive-title">4 Chỉ Đạo Hành Động Tháng Tới</h4>
          </div>
          <ul className="rp-directive-list">
            <li>
              <strong>1. Chủ động khai thác đề tài chuyên sâu:</strong> Tập trung vào thành tựu NCKH quốc tế và gương giảng viên, sinh viên tiêu biểu.
            </li>
            <li>
              <strong>2. Chuẩn hóa SEO & Thị giác:</strong> Tối ưu từ khóa tìm kiếm và tối thiểu 2 ảnh báo chí chất lượng cao trên mỗi bài xuất bản.
            </li>
            <li>
              <strong>3. Phối hợp kết nối nhanh với 18 Khoa/Viện:</strong> Tiếp nhận thông tin sự kiện hội thảo trước ít nhất 48 giờ.
            </li>
            <li>
              <strong>4. Đa kênh hóa phân phối:</strong> Tích hợp mã QR dẫn về Cổng thông tin IUH trên mọi ấn phẩm truyền thông sự kiện.
            </li>
          </ul>
        </div>
      </div>

      {/* ── Bản Xem Trước A4 In ấn Chuẩn Nghị định 30 (Khi bật Print) ── */}
      {showPrintPreview && (
        <div className="rp-print-modal-overlay">
          <div className="rp-print-modal-dialog">
            <div className="rp-print-modal-header">
              <span className="rp-print-modal-title">Xem trước Bản in A4 Chuẩn Nghị định 30/2020/NĐ-CP</span>
              <div className="rp-print-modal-controls">
                <button
                  type="button"
                  className="rp-btn-sm rp-btn-primary"
                  onClick={() => window.print()}
                >
                  In ngay (Ctrl + P)
                </button>
                <button
                  type="button"
                  className="rp-btn-sm rp-btn-secondary"
                  onClick={() => setShowPrintPreview(false)}
                >
                  Đóng
                </button>
              </div>
            </div>

            <div className="rp-print-paper-a4">
              <table className="rp-icc-header-tbl">
                <tbody>
                  <tr>
                    <td style={{ width: "48%", textAlign: "center", verticalAlign: "top" }}>
                      <div style={{ fontSize: "12pt" }}>TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP.HCM</div>
                      <div style={{ fontSize: "12pt", fontWeight: "bold" }}>TRUNG TÂM THÔNG TIN VÀ TRUYỀN THÔNG</div>
                      <div style={{ fontSize: "10pt", fontStyle: "italic", marginTop: "3px" }}>Số:       /BC-TTTT-ĐHTT</div>
                    </td>
                    <td style={{ width: "52%", textAlign: "center", verticalAlign: "top" }}>
                      <div style={{ fontSize: "12pt", fontWeight: "bold" }}>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                      <div style={{ fontSize: "13pt", fontWeight: "bold" }}>Độc lập - Tự do - Hạnh phúc</div>
                      <div style={{ fontSize: "10pt", fontStyle: "italic", marginTop: "3px" }}>
                        {isFullYear
                          ? `TP. Hồ Chí Minh, ngày 31 tháng 12 năm ${currentYear}`
                          : `TP. Hồ Chí Minh, ngày 30 tháng ${String(currentMonth).padStart(2, "0")} năm ${currentYear}`}
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>

              <div style={{ textAlign: "center", margin: "25px 0 15px 0" }}>
                <div style={{ fontSize: "15pt", fontWeight: "bold", color: "#1E3A8A" }}>BÁO CÁO ĐẶC THÙ</div>
                <div style={{ fontSize: "14pt", fontWeight: "bold", color: "#1E3A8A", textTransform: "uppercase" }}>
                  ĐÁNH GIÁ HIỆU QUẢ TRUYỀN THÔNG CỔNG THÔNG TIN ĐIỆN TỬ IUH
                </div>
                <div style={{ fontSize: "13pt", fontWeight: "bold", color: "#1E3A8A" }}>
                  {isFullYear ? `CẢ NĂM ${currentYear}` : `THÁNG ${currentMonth} NĂM ${currentYear}`}
                </div>
                <div style={{ fontSize: "10.5pt", fontStyle: "italic", color: "#64748B", marginTop: "4px" }}>
                  (Báo cáo Chiến lược Phân tích Đa chiều dành cho Giám đốc Truyền thông & Ban Giám hiệu)
                </div>
              </div>

              <div style={{ fontSize: "11pt", lineHeight: "1.6", textAlign: "justify" }}>
                <strong>I. TỔNG QUAN HIỆU SUẤT TRUYỀN THÔNG SỐ:</strong>
                <p style={{ margin: "6px 0 12px 0", textIndent: "1.27cm" }}>
                  Trong {isFullYear ? `năm ${currentYear}` : `tháng ${currentMonth}/${currentYear}`}, Cổng thông tin điện tử Trường Đại học Công nghiệp TP. Hồ Chí Minh (iuh.edu.vn) ghi nhận tổng sản lượng <strong>{totalArticles} bài viết</strong>, thu hút <strong>{totalViews.toLocaleString("vi-VN")} lượt xem</strong>. Hiệu suất tiếp cận bình quân đạt <strong>{avgViews.toLocaleString("vi-VN")} lượt xem/bài</strong>{viewsGrowth !== null ? `, tăng trưởng ${viewsGrowth >= 0 ? "+" : ""}${viewsGrowth}% so với ${isFullYear ? `năm ${currentYear - 1}` : "tháng trước"}` : ""}. Toàn trường có <strong>{viralCount} bài viết</strong> đạt trên 3.000 lượt xem (tỷ lệ {viralPct}%).
                </p>

                <strong>II. CƠ CẤU 4 NHÓM KÊNH TRUYỀN THÔNG:</strong>
                <ul style={{ margin: "6px 0 12px 20px" }}>
                  {channelStats.map((c) => (
                    <li key={c.key}>
                      {c.name}: <strong>{c.count} bài</strong> ({c.pctCount}%), thu hút <strong>{c.views.toLocaleString("vi-VN")} lượt xem</strong> (TB: {c.avg.toLocaleString("vi-VN")} lượt/bài).
                    </li>
                  ))}
                </ul>

                <strong>III. ĐỐI CHIẾU 10 TRỤ CỘT CHIẾN LƯỢC:</strong>
                <p style={{ margin: "6px 0 12px 0", textIndent: "1.27cm" }}>
                  Trụ cột dẫn đầu thu hút độc giả là <strong>{pillarStats[0]?.pillar}</strong> với {pillarStats[0]?.views.toLocaleString("vi-VN")} lượt xem. Bài viết lan tỏa lớn nhất kỳ là <em>"{topStories[0]?.title}"</em> với {(topStories[0]?.views || 0).toLocaleString("vi-VN")} lượt xem.
                </p>

                <strong>IV. ĐỊNH HƯỚNG CHIẾN LƯỢC THÁNG TIẾP THEO:</strong>
                <ol style={{ margin: "6px 0 25px 20px" }}>
                  <li>Đẩy mạnh tuyến bài chuyên sâu về nghiên cứu khoa học công nghệ và chuyển đổi số.</li>
                  <li>Tối ưu hóa từ khóa SEO trên Cổng thông tin và nâng cao chất lượng thị giác ảnh báo chí.</li>
                  <li>Tăng cường liên kết tác nghiệp nhanh với 18 Khoa/Viện tiếp nhận tin tức sớm trước 48 giờ.</li>
                  <li>Tích hợp mã QR trên poster và mạng xã hội dẫn lưu lượng trực tiếp về Cổng thông tin IUH.</li>
                </ol>
              </div>

              <table className="rp-icc-sig-tbl" style={{ width: "100%", marginTop: "20px" }}>
                <tbody>
                  <tr>
                    <td style={{ width: "50%", verticalAlign: "top" }}>
                      <div style={{ fontSize: "10pt", fontWeight: "bold", fontStyle: "italic" }}>Nơi nhận:</div>
                      <div style={{ fontSize: "9.5pt" }}>- Ban Giám hiệu (để báo cáo);</div>
                      <div style={{ fontSize: "9.5pt" }}>- Ban Giám đốc Trung tâm ICC;</div>
                      <div style={{ fontSize: "9.5pt" }}>- Các đơn vị thuộc Trường;</div>
                      <div style={{ fontSize: "9.5pt" }}>- Lưu: VT, TTTT.</div>
                    </td>
                    <td style={{ width: "50%", textAlign: "center", verticalAlign: "top" }}>
                      <div style={{ fontSize: "11.5pt", fontWeight: "bold" }}>GIÁM ĐỐC TRUYỀN THÔNG</div>
                      <div style={{ fontSize: "10pt", fontStyle: "italic" }}>(Ký, ghi rõ họ tên)</div>
                      <div style={{ height: "65px" }} />
                      <div style={{ fontSize: "12pt", fontWeight: "bold" }}>{user?.displayName || "Phan Minh Trí"}</div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
