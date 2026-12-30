"use client";

import { useCallback, useMemo, useState } from "react";
import { addDoc, collection } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";
import { IUHNewsItem } from "./NewsWebsiteReport";
import { sanitizePublicHttpUrl } from "@/lib/event-booking-constants";
import type { YearlyComparisonSummaryInput } from "@/lib/news-excel-export";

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

type SmartInsightsH2H = {
  isH2H: true;
  metricA: MonthlyMetric;
  metricB: MonthlyMetric;
  diffViews: number;
  pctViews: number | null;
  diffArticles: number;
  pctArticles: number | null;
  leaderViews: MonthlyMetric;
};

type SmartInsightsTimeline = {
  isH2H: false;
  first: MonthlyMetric;
  last: MonthlyMetric;
  peak: MonthlyMetric | null;
  totalArticles: number;
  totalViews: number;
  avgViews: number;
  overallGrowth: number | null;
};

type SmartInsights = SmartInsightsH2H | SmartInsightsTimeline;

const MONTH_NAMES = [
  "Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6",
  "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12"
];

export default function NewsComparisonView({
  user,
  allItems,
  selMonth,
  selYear,
  showToast,
}: NewsComparisonViewProps) {
  const db = useMemo(() => getFirebaseDb(), []);

  // Comparison Mode: "head_to_head" (2 tháng) | "timeline" (chuỗi thời gian) | "year_to_year" (2 năm liền kề YoY)
  const [compareMode, setCompareMode] = useState<"head_to_head" | "timeline" | "year_to_year">("head_to_head");

  // Year-to-Year mode state: Year A (Target) vs Year B (Benchmark, defaults to consecutive previous year)
  const [yoyYearA, setYoyYearA] = useState<number>(selYear);
  const [yoyYearB, setYoyYearB] = useState<number>(selYear - 1);

  // Head-to-Head mode state: Month A (Target) vs Month B (Benchmark)
  const [h2hMonthA, setH2hMonthA] = useState<string>(() => {
    return `${selYear}-${String(selMonth + 1).padStart(2, "0")}`;
  });

  const [h2hMonthB, setH2hMonthB] = useState<string>(() => {
    // Default benchmark: previous month
    let prevM = selMonth;
    let prevY = selYear;
    if (prevM === 0) {
      prevM = 12;
      prevY = selYear - 1;
    }
    return `${prevY}-${String(prevM).padStart(2, "0")}`;
  });

  // Timeline mode state: Selected Year for month-grid & selected month keys
  const [timelineYear, setTimelineYear] = useState<number>(selYear);
  const [timelineMonthKeys, setTimelineMonthKeys] = useState<string[]>(() => {
    const curM = String(selMonth + 1).padStart(2, "0");
    const p1M = selMonth === 0 ? "12" : String(selMonth).padStart(2, "0");
    const p1Y = selMonth === 0 ? selYear - 1 : selYear;
    const p2M = selMonth <= 1 ? String(12 + selMonth - 1).padStart(2, "0") : String(selMonth - 1).padStart(2, "0");
    const p2Y = selMonth <= 1 ? selYear - 1 : selYear;

    return [`${p2Y}-${p2M}`, `${p1Y}-${p1M}`, `${selYear}-${curM}`];
  });

  // Chart type toggle: "articles" | "views"
  const [chartType, setChartType] = useState<"articles" | "views">("articles");
  const [showSummaryDrawer, setShowSummaryDrawer] = useState<boolean>(false);
  const [isPushingToTasks, setIsPushingToTasks] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  // 1. Group all available data by "YYYY-MM"
  const monthlyDataMap = useMemo(() => {
    const map = new Map<string, IUHNewsItem[]>();
    for (const item of allItems) {
      if (!item.date) continue;
      const key = item.date.substring(0, 7);
      if (/^\d{4}-\d{2}$/.test(key)) {
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(item);
      }
    }
    return map;
  }, [allItems]);

  // List of distinct years with data (descending)
  const availableYears = useMemo(() => {
    const yearsSet = new Set<number>();
    for (const key of monthlyDataMap.keys()) {
      const y = parseInt(key.split("-")[0], 10);
      if (y >= 2020) yearsSet.add(y); // focus on recent active years
    }
    if (!yearsSet.has(selYear)) yearsSet.add(selYear);
    return Array.from(yearsSet).sort((a, b) => b - a);
  }, [monthlyDataMap, selYear]);

  // Helper to compute a single month's metric
  const computeMonthMetric = useCallback((key: string): MonthlyMetric => {
    const [yStr, mStr] = key.split("-");
    const y = parseInt(yStr, 10);
    const m = parseInt(mStr, 10);
    const items = monthlyDataMap.get(key) || [];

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

    return {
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
      viewsGrowth: null,
      articlesGrowth: null,
    };
  }, [monthlyDataMap]);

  // Determine active months based on compareMode
  const activeSelectedKeys = useMemo(() => {
    if (compareMode === "head_to_head") {
      if (h2hMonthA === h2hMonthB) return [h2hMonthA];
      // Sort chronologically ascending
      return [h2hMonthA, h2hMonthB].sort((a, b) => a.localeCompare(b));
    }
    return [...timelineMonthKeys].sort((a, b) => a.localeCompare(b));
  }, [compareMode, h2hMonthA, h2hMonthB, timelineMonthKeys]);

  // Compute metrics for activeSelectedKeys
  const comparisonData = useMemo((): MonthlyMetric[] => {
    const result: MonthlyMetric[] = [];
    for (let i = 0; i < activeSelectedKeys.length; i++) {
      const metric = computeMonthMetric(activeSelectedKeys[i]);

      if (i > 0) {
        const prev = result[i - 1];
        if (prev.totalViews > 0) {
          metric.viewsGrowth = Math.round(((metric.totalViews - prev.totalViews) / prev.totalViews) * 1000) / 10;
        } else if (metric.totalViews > 0) {
          metric.viewsGrowth = 100;
        }
        if (prev.totalArticles > 0) {
          metric.articlesGrowth = Math.round(((metric.totalArticles - prev.totalArticles) / prev.totalArticles) * 1000) / 10;
        } else if (metric.totalArticles > 0) {
          metric.articlesGrowth = 100;
        }
      }

      result.push(metric);
    }
    return result;
  }, [activeSelectedKeys, computeMonthMetric]);

  // Aggregate Period Metrics
  const aggregateMetrics = useMemo(() => {
    if (comparisonData.length === 0) {
      return {
        totalArticles: 0,
        totalViews: 0,
        avgViews: 0,
        peakMonth: null as MonthlyMetric | null,
        overallGrowth: null as number | null,
      };
    }

    let totalArticles = 0;
    let totalViews = 0;
    let peakMonth: MonthlyMetric | null = null;

    for (const m of comparisonData) {
      totalArticles += m.totalArticles;
      totalViews += m.totalViews;
      if (!peakMonth || m.totalViews > peakMonth.totalViews) {
        peakMonth = m;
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

    return { totalArticles, totalViews, avgViews, peakMonth, overallGrowth };
  }, [comparisonData]);

  // Quick Action Presets for Head-to-Head
  const setH2hPreset = (preset: "prev_month" | "yoy" | "peak_diff") => {
    const curKey = `${selYear}-${String(selMonth + 1).padStart(2, "0")}`;
    setH2hMonthA(curKey);

    if (preset === "prev_month") {
      let prevM = selMonth;
      let prevY = selYear;
      if (prevM === 0) {
        prevM = 12;
        prevY = selYear - 1;
      }
      setH2hMonthB(`${prevY}-${String(prevM).padStart(2, "0")}`);
      showToast(`Đang so sánh Tháng ${selMonth + 1}/${selYear} với Tháng liền trước (${prevM}/${prevY})`, "info");
    } else if (preset === "yoy") {
      const yoyKey = `${selYear - 1}-${String(selMonth + 1).padStart(2, "0")}`;
      setH2hMonthB(yoyKey);
      showToast(`Đang so sánh cùng kỳ năm trước (${selMonth + 1}/${selYear} vs ${selMonth + 1}/${selYear - 1})`, "info");
    } else if (preset === "peak_diff") {
      let peakK = curKey;
      let maxV = -1;
      for (const [k, items] of monthlyDataMap.entries()) {
        const v = items.reduce((acc, it) => acc + (it.views || 0), 0);
        if (v > maxV && k !== curKey) {
          maxV = v;
          peakK = k;
        }
      }
      setH2hMonthB(peakK);
      showToast(`Đang so sánh Tháng ${selMonth + 1}/${selYear} với Tháng đạt đỉnh lịch sử (${peakK})`, "info");
    }
  };

  // Quick Action Presets for Timeline Mode
  const setTimelinePreset = (preset: "last3" | "last6" | "year2026" | "q4" | "q3") => {
    if (preset === "last3") {
      const curM = selMonth + 1;
      const keys: string[] = [];
      for (let i = 2; i >= 0; i--) {
        let m = curM - i;
        let y = selYear;
        if (m <= 0) {
          m += 12;
          y -= 1;
        }
        keys.push(`${y}-${String(m).padStart(2, "0")}`);
      }
      setTimelineMonthKeys(keys);
    } else if (preset === "last6") {
      const curM = selMonth + 1;
      const keys: string[] = [];
      for (let i = 5; i >= 0; i--) {
        let m = curM - i;
        let y = selYear;
        if (m <= 0) {
          m += 12;
          y -= 1;
        }
        keys.push(`${y}-${String(m).padStart(2, "0")}`);
      }
      setTimelineMonthKeys(keys);
    } else if (preset === "year2026") {
      const targetYear = timelineYear;
      const keys: string[] = [];
      for (let m = 1; m <= 12; m++) {
        const k = `${targetYear}-${String(m).padStart(2, "0")}`;
        if (monthlyDataMap.has(k)) keys.push(k);
      }
      setTimelineMonthKeys(
        keys.length >= 2
          ? keys
          : Array.from({ length: 12 }, (_, idx) => `${targetYear}-${String(idx + 1).padStart(2, "0")}`)
      );
    } else if (preset === "q4") {
      setTimelineYear(selYear);
      setTimelineMonthKeys([`${selYear}-10`, `${selYear}-11`, `${selYear}-12`]);
    } else if (preset === "q3") {
      setTimelineYear(selYear);
      setTimelineMonthKeys([`${selYear}-07`, `${selYear}-08`, `${selYear}-09`]);
    }
  };

  // Toggle month in Timeline Grid
  const toggleTimelineMonth = (key: string) => {
    setTimelineMonthKeys((prev) => {
      if (prev.includes(key)) {
        if (prev.length <= 1) {
          showToast("Cần giữ ít nhất 1 tháng trong danh sách chọn.", "warning");
          return prev;
        }
        return prev.filter((k) => k !== key);
      } else {
        return [...prev, key];
      }
    });
  };

  // Yearly summary computation for 2-Year YoY mode
  const computeYearSummary = useCallback((targetYear: number): YearlyComparisonSummaryInput => {
    const monthlyBreakdown: YearlyComparisonSummaryInput["monthlyBreakdown"] = [];
    const items: IUHNewsItem[] = [];
    let countNews = 0;
    let countNotify = 0;
    let countResearch = 0;
    let countCoop = 0;
    let totalViews = 0;
    let topArticle: IUHNewsItem | null = null;

    for (let m = 1; m <= 12; m += 1) {
      const key = `${targetYear}-${String(m).padStart(2, "0")}`;
      const mMetric = computeMonthMetric(key);
      items.push(...mMetric.items);
      countNews += mMetric.countNews;
      countNotify += mMetric.countNotify;
      countResearch += mMetric.countResearch;
      countCoop += mMetric.countCoop;
      totalViews += mMetric.totalViews;
      if (mMetric.topArticle && (!topArticle || (mMetric.topArticle.views || 0) > (topArticle.views || 0))) {
        topArticle = mMetric.topArticle;
      }
      monthlyBreakdown.push({
        month: m,
        totalArticles: mMetric.totalArticles,
        countNews: mMetric.countNews,
        countNotify: mMetric.countNotify,
        countResearch: mMetric.countResearch,
        countCoop: mMetric.countCoop,
        totalViews: mMetric.totalViews,
        avgViews: mMetric.avgViews,
        topArticle: mMetric.topArticle,
      });
    }

    const totalArticles = items.length;
    const avgViews = totalArticles > 0 ? Math.round(totalViews / totalArticles) : 0;

    return {
      year: targetYear,
      totalArticles,
      countNews,
      countNotify,
      countResearch,
      countCoop,
      totalViews,
      avgViews,
      topArticle,
      items,
      monthlyBreakdown,
    };
  }, [computeMonthMetric]);

  const yoySummary = useMemo(() => {
    const metricA = computeYearSummary(yoyYearA);
    const metricB = computeYearSummary(yoyYearB);
    const diffViews = metricA.totalViews - metricB.totalViews;
    const pctViews =
      metricB.totalViews > 0 ? Math.round((diffViews / metricB.totalViews) * 1000) / 10 : null;
    const diffArticles = metricA.totalArticles - metricB.totalArticles;
    const pctArticles =
      metricB.totalArticles > 0
        ? Math.round((diffArticles / metricB.totalArticles) * 1000) / 10
        : null;
    const diffAvgViews = metricA.avgViews - metricB.avgViews;
    const pctAvgViews =
      metricB.avgViews > 0 ? Math.round((diffAvgViews / metricB.avgViews) * 1000) / 10 : null;
    const maxMonthlyArticles = Math.max(
      ...metricA.monthlyBreakdown.map((m) => m.totalArticles),
      ...metricB.monthlyBreakdown.map((m) => m.totalArticles),
      5
    );
    const maxMonthlyViews = Math.max(
      ...metricA.monthlyBreakdown.map((m) => m.totalViews),
      ...metricB.monthlyBreakdown.map((m) => m.totalViews),
      1000
    );

    return {
      metricA,
      metricB,
      diffViews,
      pctViews,
      diffArticles,
      pctArticles,
      diffAvgViews,
      pctAvgViews,
      maxMonthlyArticles: Math.ceil(maxMonthlyArticles * 1.15),
      maxMonthlyViews: Math.ceil(maxMonthlyViews * 1.15),
    };
  }, [yoyYearA, yoyYearB, computeYearSummary]);

  const consecutiveYearPairs = useMemo(() => {
    const pairs: Array<{ a: number; b: number }> = [];
    for (const y of availableYears) {
      if (y - 1 >= 2020 && !pairs.some((p) => p.a === y && p.b === y - 1)) {
        pairs.push({ a: y, b: y - 1 });
      }
    }
    return pairs.slice(0, 4);
  }, [availableYears]);

  // Smart Insights Text Generator
  const smartInsights: SmartInsights | null = useMemo(() => {
    if (comparisonData.length < 2) return null;

    if (compareMode === "head_to_head") {
      const metricA = computeMonthMetric(h2hMonthA);
      const metricB = computeMonthMetric(h2hMonthB);

      const diffViews = metricA.totalViews - metricB.totalViews;
      const pctViews = metricB.totalViews > 0
        ? Math.round((diffViews / metricB.totalViews) * 1000) / 10
        : null;

      const diffArticles = metricA.totalArticles - metricB.totalArticles;
      const pctArticles = metricB.totalArticles > 0
        ? Math.round((diffArticles / metricB.totalArticles) * 1000) / 10
        : null;

      return {
        isH2H: true,
        metricA,
        metricB,
        diffViews,
        pctViews,
        diffArticles,
        pctArticles,
        leaderViews: metricA.totalViews >= metricB.totalViews ? metricA : metricB,
      };
    } else {
      const first = comparisonData[0];
      const last = comparisonData[comparisonData.length - 1];
      const peak = aggregateMetrics.peakMonth;

      return {
        isH2H: false,
        first,
        last,
        peak,
        totalArticles: aggregateMetrics.totalArticles,
        totalViews: aggregateMetrics.totalViews,
        avgViews: aggregateMetrics.avgViews,
        overallGrowth: aggregateMetrics.overallGrowth,
      };
    }
  }, [compareMode, h2hMonthA, h2hMonthB, comparisonData, aggregateMetrics, computeMonthMetric]);

  const h2hInsight = smartInsights && smartInsights.isH2H ? smartInsights : null;
  const timelineInsight = smartInsights && !smartInsights.isH2H ? smartInsights : null;

  // Max values for chart scaling
  const chartMaxArticles = useMemo(() => {
    const max = Math.max(...comparisonData.map((d) => d.totalArticles), 5);
    return Math.ceil(max * 1.15);
  }, [comparisonData]);

  const chartMaxViews = useMemo(() => {
    const max = Math.max(...comparisonData.map((d) => d.totalViews), 1000);
    return Math.ceil(max * 1.15);
  }, [comparisonData]);

  // Executive Analytical Text
  const generatedSummaryText = useMemo(() => {
    if (compareMode === "year_to_year") {
      if (yoyYearA === yoyYearB) return "";
      const { metricA, metricB, diffViews, pctViews, diffArticles, pctArticles } = yoySummary;
      let text = `BÁO CÁO SO SÁNH HIỆU SUẤT WEBSITE IUH 2 NĂM: NĂM ${metricA.year} VS NĂM ${metricB.year}\n`;
      text += `═══════════════════════════════════════════════════════════════\n\n`;
      text += `1. TỔNG QUAN CHỈ TIÊU NĂM:\n`;
      text += `+ Tổng sản lượng bài viết:\n`;
      text += `  - Năm ${metricA.year}: ${metricA.totalArticles} bài (${metricA.countNews} Tin, ${metricA.countNotify} TB, ${metricA.countResearch} NCKH, ${metricA.countCoop} HT)\n`;
      text += `  - Năm ${metricB.year}: ${metricB.totalArticles} bài (${metricB.countNews} Tin, ${metricB.countNotify} TB, ${metricB.countResearch} NCKH, ${metricB.countCoop} HT)\n`;
      text += `  - Biến động YoY: ${diffArticles >= 0 ? `+${diffArticles}` : diffArticles} bài${pctArticles !== null ? ` (${pctArticles >= 0 ? "+" : ""}${pctArticles}%)` : ""}\n`;
      text += `+ Tổng lượt xem cổng tin:\n`;
      text += `  - Năm ${metricA.year}: ${metricA.totalViews.toLocaleString("vi-VN")} lượt xem (TB ~${metricA.avgViews.toLocaleString("vi-VN")}/bài)\n`;
      text += `  - Năm ${metricB.year}: ${metricB.totalViews.toLocaleString("vi-VN")} lượt xem (TB ~${metricB.avgViews.toLocaleString("vi-VN")}/bài)\n`;
      text += `  - Tăng trưởng YoY: ${diffViews >= 0 ? `+${diffViews.toLocaleString("vi-VN")}` : diffViews.toLocaleString("vi-VN")} lượt${pctViews !== null ? ` (${pctViews >= 0 ? "+" : ""}${pctViews}%)` : ""}\n\n`;
      text += `2. ĐỐI CHIẾU TỪNG THÁNG (T1–T12):\n`;
      for (let m = 1; m <= 12; m += 1) {
        const aM = metricA.monthlyBreakdown[m - 1];
        const bM = metricB.monthlyBreakdown[m - 1];
        const g =
          bM.totalViews > 0
            ? `${Math.round(((aM.totalViews - bM.totalViews) / bM.totalViews) * 1000) / 10 >= 0 ? "+" : ""}${Math.round(((aM.totalViews - bM.totalViews) / bM.totalViews) * 1000) / 10}%`
            : "—";
        text += `+ Tháng ${String(m).padStart(2, "0")}: Năm ${metricA.year} (${aM.totalArticles} bài / ${aM.totalViews.toLocaleString("vi-VN")} lượt) vs Năm ${metricB.year} (${bM.totalArticles} bài / ${bM.totalViews.toLocaleString("vi-VN")} lượt) | YoY: ${g}\n`;
      }
      text += `\n═══════════════════════════════════════════════════════════════\n`;
      text += `Nguồn dữ liệu: Cổng thông tin điện tử Trường Đại học Công nghiệp TP.HCM (iuh.edu.vn)`;
      return text;
    }

    if (comparisonData.length < 2) return "";

    const firstMonth = comparisonData[0];
    const lastMonth = comparisonData[comparisonData.length - 1];

    let text = `BÁO CÁO ĐỐI CHIẾU HIỆU SUẤT TRUYỀN THÔNG WEBSITE IUH\n`;
    text += `Giai đoạn đối chiếu: ${firstMonth.label} – ${lastMonth.label} (${comparisonData.length} kỳ tháng)\n`;
    text += `═══════════════════════════════════════════════════════════════\n\n`;

    text += `1. TỔNG QUAN HIỆU SUẤT:\n`;
    text += `+ Tổng sản lượng tin bài xuất bản: ${aggregateMetrics.totalArticles} bài viết\n`;
    text += `+ Tổng lượt xem toàn cổng thông tin: ${aggregateMetrics.totalViews.toLocaleString("vi-VN")} lượt xem\n`;
    text += `+ Lượt xem trung bình: ~${aggregateMetrics.avgViews.toLocaleString("vi-VN")} lượt/bài\n`;
    if (aggregateMetrics.peakMonth) {
      text += `+ Tháng đạt đỉnh lượt xem: ${aggregateMetrics.peakMonth.label} với ${aggregateMetrics.peakMonth.totalViews.toLocaleString("vi-VN")} lượt xem (${aggregateMetrics.peakMonth.totalArticles} bài viết)\n`;
    }
    if (aggregateMetrics.overallGrowth !== null) {
      const sign = aggregateMetrics.overallGrowth >= 0 ? "+" : "";
      text += `+ Tăng trưởng toàn kỳ: ${sign}${aggregateMetrics.overallGrowth}%\n`;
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
  }, [compareMode, yoyYearA, yoyYearB, yoySummary, comparisonData, aggregateMetrics]);

  const isComparisonValid =
    compareMode === "year_to_year" ? yoyYearA !== yoyYearB : comparisonData.length >= 2;

  // Copy Summary
  const handleCopySummary = () => {
    if (!generatedSummaryText) {
      showToast(
        compareMode === "year_to_year"
          ? "Vui lòng chọn 2 năm khác nhau để sao chép báo cáo."
          : "Vui lòng chọn ít nhất 2 tháng để sao chép báo cáo.",
        "warning"
      );
      return;
    }
    navigator.clipboard.writeText(generatedSummaryText);
    showToast(
      compareMode === "year_to_year"
        ? `Đã sao chép báo cáo so sánh Năm ${yoyYearA} vs ${yoyYearB} vào bộ nhớ tạm!`
        : `Đã sao chép báo cáo đối chiếu ${comparisonData.length} tháng vào bộ nhớ tạm!`,
      "success"
    );
  };

  // Export Excel (.xlsx) using ExcelJS
  const handleExportExcel = async () => {
    if (!isComparisonValid) {
      showToast(
        compareMode === "year_to_year"
          ? "Vui lòng chọn 2 năm khác nhau để xuất Excel."
          : "Vui lòng chọn ít nhất 2 tháng để xuất dữ liệu.",
        "warning"
      );
      return;
    }

    setIsExportingExcel(true);
    try {
      const { exportYearlyComparisonExcel, exportComparisonExcel } = await import("@/lib/news-excel-export");
      if (compareMode === "year_to_year") {
        await exportYearlyComparisonExcel(yoySummary.metricA, yoySummary.metricB);
        showToast(
          `Đã tải xuống file Excel so sánh Năm ${yoyYearA} vs Năm ${yoyYearB} (.xlsx)!`,
          "success"
        );
      } else {
        await exportComparisonExcel(comparisonData, aggregateMetrics);
        showToast("Đã tải xuống file Excel (.xlsx) đối chiếu hiệu suất tin tức!", "success");
      }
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
    if (!isComparisonValid) {
      showToast("Vui lòng chọn đủ kỳ đối chiếu để nạp vào báo cáo.", "warning");
      return;
    }

    setIsPushingToTasks(true);
    try {
      const tasksCol = collection(db, "users", user.uid, "tasks");
      const today = new Date().toISOString().slice(0, 10);
      const taskTitle =
        compareMode === "year_to_year"
          ? `Báo cáo so sánh hiệu suất Website IUH: Năm ${yoyYearA} vs Năm ${yoyYearB}`
          : `Báo cáo đối chiếu hiệu suất tin bài Website IUH (${comparisonData[0].shortLabel} – ${comparisonData[comparisonData.length - 1].shortLabel})`;

      await addDoc(tasksCol, {
        title: taskTitle,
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

      showToast("Đã nạp thành công báo cáo đối chiếu vào Báo cáo tháng Mục I.1!", "success");
    } catch (err) {
      console.error("Lỗi nạp báo cáo đối chiếu:", err);
      showToast("Không thể nạp vào Báo cáo tháng.", "error");
    } finally {
      setIsPushingToTasks(false);
    }
  };

  return (
    <div className="rp-compare-container">
      {/* ── TOP SMART NAVIGATION & MODE SWITCHER ── */}
      <div className="rp-smart-header">
        <div className="rp-smart-modes">
          <button
            type="button"
            className={`rp-smart-mode-btn ${compareMode === "head_to_head" ? "active" : ""}`}
            onClick={() => setCompareMode("head_to_head")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
            </svg>
            <span>So sánh 2 Tháng (Đối đầu A / B)</span>
          </button>

          <button
            type="button"
            className={`rp-smart-mode-btn ${compareMode === "timeline" ? "active" : ""}`}
            onClick={() => setCompareMode("timeline")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <line x1="18" y1="20" x2="18" y2="10" />
              <line x1="12" y1="20" x2="12" y2="4" />
              <line x1="6" y1="20" x2="6" y2="14" />
            </svg>
            <span>Chuỗi Thời gian (Đa tháng)</span>
          </button>

          <button
            type="button"
            className={`rp-smart-mode-btn ${compareMode === "year_to_year" ? "active" : ""}`}
            onClick={() => setCompareMode("year_to_year")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <span>So sánh 2 Năm liền kề (YoY)</span>
          </button>
        </div>

        {/* Global Action Toolbar */}
        <div className="rp-smart-actions">
          <button
            type="button"
            className="rp-btn-action rp-btn-copy"
            onClick={handleCopySummary}
            disabled={!isComparisonValid}
            title="Sao chép toàn bộ nhận định và dữ liệu đối chiếu"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            <span>Sao chép nhận định</span>
          </button>

          <button
            type="button"
            className="rp-btn-action rp-btn-download"
            onClick={handleExportExcel}
            disabled={isExportingExcel || !isComparisonValid}
            title="Tải bảng đối chiếu dạng file Excel (.xlsx) chuẩn ICC"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="8" y1="13" x2="16" y2="13" />
              <line x1="8" y1="17" x2="16" y2="17" />
              <line x1="10" y1="9" x2="8" y2="9" />
            </svg>
            <span>{isExportingExcel ? "Đang xuất..." : "Tải Excel (.xlsx)"}</span>
          </button>

          <button
            type="button"
            className="rp-btn-action rp-btn-push"
            onClick={handlePushToTasks}
            disabled={isPushingToTasks || !isComparisonValid}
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

      {/* ── MODE 1: HEAD-TO-HEAD (2 THÁNG ĐỐI ĐẦU) ── */}
      {compareMode === "head_to_head" && (
        <div className="rp-h2h-selector-card">
          <div className="rp-h2h-controls-row">
            {/* Box Tháng A */}
            <div className="rp-h2h-box">
              <span className="rp-h2h-box-label">Kỳ Báo Cáo (Tháng A)</span>
              <div className="rp-h2h-selects">
                <select
                  className="rp-select"
                  value={h2hMonthA.split("-")[1]}
                  onChange={(e) => {
                    const y = h2hMonthA.split("-")[0];
                    setH2hMonthA(`${y}-${e.target.value}`);
                  }}
                >
                  {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((m, idx) => (
                    <option key={m} value={m}>{MONTH_NAMES[idx]}</option>
                  ))}
                </select>
                <select
                  className="rp-select"
                  value={h2hMonthA.split("-")[0]}
                  onChange={(e) => {
                    const m = h2hMonthA.split("-")[1];
                    setH2hMonthA(`${e.target.value}-${m}`);
                  }}
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* VS Badge */}
            <div className="rp-h2h-vs-badge">
              <span>ĐỐI CHIẾU</span>
            </div>

            {/* Box Tháng B */}
            <div className="rp-h2h-box">
              <span className="rp-h2h-box-label">Kỳ Đối Chứng (Tháng B)</span>
              <div className="rp-h2h-selects">
                <select
                  className="rp-select"
                  value={h2hMonthB.split("-")[1]}
                  onChange={(e) => {
                    const y = h2hMonthB.split("-")[0];
                    setH2hMonthB(`${y}-${e.target.value}`);
                  }}
                >
                  {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((m, idx) => (
                    <option key={m} value={m}>{MONTH_NAMES[idx]}</option>
                  ))}
                </select>
                <select
                  className="rp-select"
                  value={h2hMonthB.split("-")[0]}
                  onChange={(e) => {
                    const m = h2hMonthB.split("-")[1];
                    setH2hMonthB(`${e.target.value}-${m}`);
                  }}
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Quick presets for H2H */}
          <div className="rp-h2h-quick-presets">
            <span className="rp-h2h-quick-label">Gợi ý so sánh 1-chạm:</span>
            <button
              type="button"
              className="rp-smart-pill-btn"
              onClick={() => setH2hPreset("prev_month")}
            >
              So với Tháng liền trước
            </button>
            <button
              type="button"
              className="rp-smart-pill-btn"
              onClick={() => setH2hPreset("yoy")}
            >
              So với Cùng kỳ năm ngoái (YoY)
            </button>
            <button
              type="button"
              className="rp-smart-pill-btn"
              onClick={() => setH2hPreset("peak_diff")}
            >
              So với Tháng đạt đỉnh
            </button>
          </div>
        </div>
      )}

      {/* ── MODE 2: TIMELINE (CHUỖI THỜI GIAN) ── */}
      {compareMode === "timeline" && (
        <div className="rp-timeline-selector-card">
          <div className="rp-timeline-top-row">
            <div className="rp-timeline-presets">
              <span className="rp-h2h-quick-label">Mốc nhanh:</span>
              <button
                type="button"
                className="rp-smart-pill-btn"
                onClick={() => setTimelinePreset("last3")}
              >
                3 tháng gần nhất
              </button>
              <button
                type="button"
                className="rp-smart-pill-btn"
                onClick={() => setTimelinePreset("last6")}
              >
                6 tháng gần nhất
              </button>
              <button
                type="button"
                className="rp-smart-pill-btn"
                onClick={() => setTimelinePreset("year2026")}
              >
                Cả năm {timelineYear}
              </button>
              <button
                type="button"
                className="rp-smart-pill-btn"
                onClick={() => setTimelinePreset("q4")}
              >
                Quý 4/{selYear}
              </button>
              <button
                type="button"
                className="rp-smart-pill-btn"
                onClick={() => setTimelinePreset("q3")}
              >
                Quý 3/{selYear}
              </button>
            </div>

            <div className="rp-timeline-year-select">
              <span className="rp-select-label">Xem năm:</span>
              <select
                className="rp-select"
                value={timelineYear}
                onChange={(e) => setTimelineYear(Number(e.target.value))}
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Interactive 12-Month Grid for Selected Year */}
          <div className="rp-timeline-months-grid">
            {Array.from({ length: 12 }, (_, i) => {
              const mNum = i + 1;
              const mStr = String(mNum).padStart(2, "0");
              const k = `${timelineYear}-${mStr}`;
              const count = monthlyDataMap.get(k)?.length || 0;
              const isSelected = timelineMonthKeys.includes(k);

              return (
                <button
                  key={k}
                  type="button"
                  className={`rp-timeline-month-cell ${isSelected ? "selected" : ""} ${count === 0 ? "empty" : ""}`}
                  onClick={() => toggleTimelineMonth(k)}
                  title={`${MONTH_NAMES[i]}/${timelineYear}: ${count} bài viết`}
                >
                  <span className="rp-cell-month">T{mNum}</span>
                  <span className="rp-cell-count">{count > 0 ? `${count} bài` : "0"}</span>
                  <span className="rp-cell-checkbox">
                    {isSelected && (
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── MODE 3: YEAR-TO-YEAR (SO SÁNH 2 NĂM LIỀN KỀ) ── */}
      {compareMode === "year_to_year" && (
        <div className="rp-h2h-selector-card">
          <div className="rp-h2h-controls-row">
            <div className="rp-h2h-box">
              <span className="rp-h2h-box-label">Năm Báo Cáo (Năm A)</span>
              <div className="rp-h2h-selects">
                <select
                  className="rp-select"
                  value={yoyYearA}
                  onChange={(e) => setYoyYearA(Number(e.target.value))}
                  aria-label="Chọn Năm A"
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      Cả năm {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rp-h2h-vs-badge">
              <span>SO VỚI</span>
            </div>

            <div className="rp-h2h-box">
              <span className="rp-h2h-box-label">Năm Đối Chứng (Năm B)</span>
              <div className="rp-h2h-selects">
                <select
                  className="rp-select"
                  value={yoyYearB}
                  onChange={(e) => setYoyYearB(Number(e.target.value))}
                  aria-label="Chọn Năm B"
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      Cả năm {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="rp-h2h-quick-presets">
            <span className="rp-h2h-quick-label">Cặp 2 năm liền kề:</span>
            {consecutiveYearPairs.map((pair) => (
              <button
                key={`${pair.a}_${pair.b}`}
                type="button"
                className="rp-smart-pill-btn"
                onClick={() => {
                  setYoyYearA(pair.a);
                  setYoyYearB(pair.b);
                }}
              >
                Năm {pair.a} vs {pair.b}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── YEAR-TO-YEAR CONTENT OR MONTHLY CONTENT ── */}
      {compareMode === "year_to_year" ? (
        yoyYearA === yoyYearB ? (
          <div className="rp-compare-empty-alert">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <div>
              <h4 className="rp-compare-alert-title">Hai năm đang chọn trùng nhau</h4>
              <p className="rp-compare-alert-desc">
                Vui lòng chọn 2 năm khác nhau (ví dụ: Năm 2026 và Năm 2025) để đối chiếu hiệu suất cả năm và từng tháng.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Smart Insights for 2 Years */}
            <div className="rp-smart-insights-card">
              <div className="rp-insights-header">
                <div className="rp-insights-title">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                  </svg>
                  <span>Nhận định Hiệu suất 2 Năm: {yoyYearA} so với {yoyYearB}</span>
                </div>
                <span className="rp-insights-tag">Đối chiếu YoY 12 tháng</span>
              </div>

              <div className="rp-insights-grid">
                <div className="rp-insight-point">
                  <span className="rp-insight-bullet">&bull;</span>
                  <div>
                    <strong>Tổng lượt xem năm {yoyYearA}: </strong>
                    Đạt <strong>{yoySummary.metricA.totalViews.toLocaleString("vi-VN")}</strong> lượt (TB ~{yoySummary.metricA.avgViews.toLocaleString("vi-VN")}/bài)
                    {yoySummary.pctViews !== null && (
                      <span className={`rp-insight-growth ${yoySummary.pctViews >= 0 ? "up" : "down"}`}>
                        {" "}({yoySummary.pctViews >= 0 ? "+" : ""}{yoySummary.pctViews}% so với năm {yoyYearB})
                      </span>
                    )}.
                  </div>
                </div>
                <div className="rp-insight-point">
                  <span className="rp-insight-bullet">&bull;</span>
                  <div>
                    <strong>Sản lượng bài viết năm {yoyYearA}: </strong>
                    Xuất bản <strong>{yoySummary.metricA.totalArticles}</strong> bài viết so với{" "}
                    <strong>{yoySummary.metricB.totalArticles}</strong> bài năm {yoyYearB}
                    {yoySummary.pctArticles !== null && (
                      <span className={`rp-insight-growth ${yoySummary.pctArticles >= 0 ? "up" : "down"}`}>
                        {" "}({yoySummary.diffArticles >= 0 ? `+${yoySummary.diffArticles}` : yoySummary.diffArticles} bài, {yoySummary.pctArticles >= 0 ? "+" : ""}{yoySummary.pctArticles}%)
                      </span>
                    )}.
                  </div>
                </div>
                {yoySummary.metricA.topArticle && (
                  <div className="rp-insight-point">
                    <span className="rp-insight-bullet">&bull;</span>
                    <div>
                      <strong>Bài viết nổi bật nhất năm {yoyYearA}: </strong>
                      &ldquo;{yoySummary.metricA.topArticle.title}&rdquo; với{" "}
                      <strong>{(yoySummary.metricA.topArticle.views || 0).toLocaleString("vi-VN")}</strong> lượt xem.
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Yearly Head-to-Head Summary Table */}
            <div className="rp-card">
              <div className="rp-card-header">
                <h3 className="rp-card-title">Bảng Tổng hợp So sánh Năm {yoyYearA} vs Năm {yoyYearB}</h3>
              </div>
              <div className="rp-table-wrapper">
                <table className="rp-table rp-h2h-table">
                  <thead>
                    <tr>
                      <th style={{ width: "240px" }}>Chỉ số Hiệu suất</th>
                      <th style={{ textAlign: "right", width: "160px" }}>Năm {yoyYearA}</th>
                      <th style={{ textAlign: "right", width: "160px" }}>Năm {yoyYearB}</th>
                      <th style={{ textAlign: "center", width: "150px" }}>Chênh lệch (Δ)</th>
                      <th>Tăng trưởng YoY</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="font-semibold text-slate-800">Tổng sản lượng bài viết</td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>{yoySummary.metricA.totalArticles} bài</td>
                      <td style={{ textAlign: "right", color: "#64748b" }}>{yoySummary.metricB.totalArticles} bài</td>
                      <td style={{ textAlign: "center" }}>
                        <span className={`rp-diff-badge ${yoySummary.diffArticles >= 0 ? "up" : "down"}`}>
                          {yoySummary.diffArticles >= 0 ? `+${yoySummary.diffArticles}` : yoySummary.diffArticles} bài
                        </span>
                      </td>
                      <td>
                        <span className={`rp-growth-badge ${yoySummary.pctArticles !== null && yoySummary.pctArticles >= 0 ? "growth-up" : "growth-down"}`}>
                          {yoySummary.pctArticles !== null ? `${yoySummary.pctArticles >= 0 ? "+" : ""}${yoySummary.pctArticles}%` : "—"}
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="text-slate-700 pl-4">└ Tin tức</td>
                      <td style={{ textAlign: "right" }}>{yoySummary.metricA.countNews}</td>
                      <td style={{ textAlign: "right", color: "#64748b" }}>{yoySummary.metricB.countNews}</td>
                      <td style={{ textAlign: "center" }}>
                        <span className="text-xs font-semibold text-slate-600">
                          {yoySummary.metricA.countNews - yoySummary.metricB.countNews >= 0
                            ? `+${yoySummary.metricA.countNews - yoySummary.metricB.countNews}`
                            : yoySummary.metricA.countNews - yoySummary.metricB.countNews}
                        </span>
                      </td>
                      <td className="text-xs text-slate-500">Hoạt động chung</td>
                    </tr>
                    <tr>
                      <td className="text-slate-700 pl-4">└ Thông báo</td>
                      <td style={{ textAlign: "right" }}>{yoySummary.metricA.countNotify}</td>
                      <td style={{ textAlign: "right", color: "#64748b" }}>{yoySummary.metricB.countNotify}</td>
                      <td style={{ textAlign: "center" }}>
                        <span className="text-xs font-semibold text-slate-600">
                          {yoySummary.metricA.countNotify - yoySummary.metricB.countNotify >= 0
                            ? `+${yoySummary.metricA.countNotify - yoySummary.metricB.countNotify}`
                            : yoySummary.metricA.countNotify - yoySummary.metricB.countNotify}
                        </span>
                      </td>
                      <td className="text-xs text-slate-500">Đào tạo &amp; học vụ</td>
                    </tr>
                    <tr>
                      <td className="text-slate-700 pl-4">└ Nghiên cứu &amp; ĐMST</td>
                      <td style={{ textAlign: "right" }}>{yoySummary.metricA.countResearch}</td>
                      <td style={{ textAlign: "right", color: "#64748b" }}>{yoySummary.metricB.countResearch}</td>
                      <td style={{ textAlign: "center" }}>
                        <span className="text-xs font-semibold text-slate-600">
                          {yoySummary.metricA.countResearch - yoySummary.metricB.countResearch >= 0
                            ? `+${yoySummary.metricA.countResearch - yoySummary.metricB.countResearch}`
                            : yoySummary.metricA.countResearch - yoySummary.metricB.countResearch}
                        </span>
                      </td>
                      <td className="text-xs text-slate-500">Khoa học &amp; công nghệ</td>
                    </tr>
                    <tr>
                      <td className="text-slate-700 pl-4">└ Hợp tác Doanh nghiệp</td>
                      <td style={{ textAlign: "right" }}>{yoySummary.metricA.countCoop}</td>
                      <td style={{ textAlign: "right", color: "#64748b" }}>{yoySummary.metricB.countCoop}</td>
                      <td style={{ textAlign: "center" }}>
                        <span className="text-xs font-semibold text-slate-600">
                          {yoySummary.metricA.countCoop - yoySummary.metricB.countCoop >= 0
                            ? `+${yoySummary.metricA.countCoop - yoySummary.metricB.countCoop}`
                            : yoySummary.metricA.countCoop - yoySummary.metricB.countCoop}
                        </span>
                      </td>
                      <td className="text-xs text-slate-500">Đối ngoại &amp; Quốc tế</td>
                    </tr>
                    <tr className="bg-slate-50 font-semibold">
                      <td className="text-slate-900">Tổng lượt xem cả năm</td>
                      <td style={{ textAlign: "right", color: "#1e40af", fontSize: "14px" }}>
                        {yoySummary.metricA.totalViews.toLocaleString("vi-VN")}
                      </td>
                      <td style={{ textAlign: "right", color: "#64748b" }}>
                        {yoySummary.metricB.totalViews.toLocaleString("vi-VN")}
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <span className={`rp-diff-badge ${yoySummary.diffViews >= 0 ? "up" : "down"}`}>
                          {yoySummary.diffViews >= 0
                            ? `+${yoySummary.diffViews.toLocaleString("vi-VN")}`
                            : yoySummary.diffViews.toLocaleString("vi-VN")}
                        </span>
                      </td>
                      <td>
                        <span className={`rp-growth-badge ${yoySummary.pctViews !== null && yoySummary.pctViews >= 0 ? "growth-up" : "growth-down"}`}>
                          {yoySummary.pctViews !== null ? `${yoySummary.pctViews >= 0 ? "+" : ""}${yoySummary.pctViews}%` : "—"}
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="text-slate-800">Lượt xem trung bình / bài</td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>
                        ~{yoySummary.metricA.avgViews.toLocaleString("vi-VN")}
                      </td>
                      <td style={{ textAlign: "right", color: "#64748b" }}>
                        ~{yoySummary.metricB.avgViews.toLocaleString("vi-VN")}
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <span className="text-xs font-semibold text-slate-700">
                          {yoySummary.diffAvgViews >= 0 ? `+${yoySummary.diffAvgViews}` : yoySummary.diffAvgViews}
                        </span>
                      </td>
                      <td className="text-xs text-slate-600">
                        {yoySummary.pctAvgViews !== null ? `${yoySummary.pctAvgViews >= 0 ? "+" : ""}${yoySummary.pctAvgViews}%` : "—"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Dual-Year 12-Month Chart */}
            <div className="rp-card">
              <div className="rp-card-header">
                <h3 className="rp-card-title">
                  Biểu đồ Đối chiếu 12 Tháng: Năm {yoyYearA} vs Năm {yoyYearB}
                </h3>
                <div className="rp-chart-toggle-group">
                  <button
                    type="button"
                    className={`rp-chart-toggle-btn ${chartType === "articles" ? "active" : ""}`}
                    onClick={() => setChartType("articles")}
                  >
                    <span>Số bài viết</span>
                  </button>
                  <button
                    type="button"
                    className={`rp-chart-toggle-btn ${chartType === "views" ? "active" : ""}`}
                    onClick={() => setChartType("views")}
                  >
                    <span>Lượt xem</span>
                  </button>
                </div>
              </div>

              <div className="rp-chart-legend">
                <div className="rp-legend-item">
                  <span className="rp-legend-dot" style={{ background: "#94a3b8" }} />
                  <span>Năm {yoyYearB}</span>
                </div>
                <div className="rp-legend-item">
                  <span className="rp-legend-dot" style={{ background: "#1e40af" }} />
                  <span>Năm {yoyYearA}</span>
                </div>
              </div>

              <div className="rp-svg-chart-container">
                <div className="rp-bar-chart">
                  {Array.from({ length: 12 }, (_, idx) => {
                    const m = idx + 1;
                    const aM = yoySummary.metricA.monthlyBreakdown[idx];
                    const bM = yoySummary.metricB.monthlyBreakdown[idx];
                    const valA = chartType === "articles" ? aM.totalArticles : aM.totalViews;
                    const valB = chartType === "articles" ? bM.totalArticles : bM.totalViews;
                    const maxScale =
                      chartType === "articles"
                        ? yoySummary.maxMonthlyArticles
                        : yoySummary.maxMonthlyViews;
                    const pctA = valA > 0 ? Math.min(100, Math.max(4, Math.round((valA / maxScale) * 100))) : 0;
                    const pctB = valB > 0 ? Math.min(100, Math.max(4, Math.round((valB / maxScale) * 100))) : 0;
                    const labelVal =
                      chartType === "articles"
                        ? `${valA}/${valB}`
                        : valA >= 1000
                          ? `${(valA / 1000).toFixed(0)}k`
                          : String(valA);
                    return (
                      <div key={m} className="rp-chart-col">
                        <div className="rp-chart-bar-val" title={`T${m}: ${valA.toLocaleString("vi-VN")} (${yoyYearA}) vs ${valB.toLocaleString("vi-VN")} (${yoyYearB})`}>
                          {labelVal}
                        </div>
                        <div className="rp-chart-bar-track rp-dual-track">
                          <div
                            className="rp-chart-bar-fill"
                            style={{ height: `${pctB}%`, background: "#94a3b8" }}
                            title={`Tháng ${m}/${yoyYearB}: ${valB.toLocaleString("vi-VN")}`}
                          />
                          <div
                            className="rp-chart-bar-fill"
                            style={{ height: `${pctA}%`, background: "#1e40af" }}
                            title={`Tháng ${m}/${yoyYearA}: ${valA.toLocaleString("vi-VN")}`}
                          />
                        </div>
                        <div className="rp-chart-col-label">T{m}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Monthly YoY Matrix Table */}
            <div className="rp-card">
              <div className="rp-card-header">
                <h3 className="rp-card-title">
                  Bảng Đối chiếu Chi tiết 12 Tháng (Năm {yoyYearA} vs Năm {yoyYearB})
                </h3>
              </div>
              <div className="rp-table-wrapper">
                <table className="rp-table">
                  <thead>
                    <tr>
                      <th style={{ width: "100px" }}>Tháng</th>
                      <th style={{ textAlign: "right" }}>Bài ({yoyYearB})</th>
                      <th style={{ textAlign: "right" }}>Views ({yoyYearB})</th>
                      <th style={{ textAlign: "right" }}>Bài ({yoyYearA})</th>
                      <th style={{ textAlign: "right" }}>Views ({yoyYearA})</th>
                      <th style={{ textAlign: "right" }}>Δ Bài</th>
                      <th style={{ textAlign: "right" }}>Δ Views</th>
                      <th style={{ textAlign: "center" }}>Tăng trưởng YoY</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: 12 }, (_, idx) => {
                      const m = idx + 1;
                      const aM = yoySummary.metricA.monthlyBreakdown[idx];
                      const bM = yoySummary.metricB.monthlyBreakdown[idx];
                      const dArt = aM.totalArticles - bM.totalArticles;
                      const dViews = aM.totalViews - bM.totalViews;
                      const pctYoy =
                        bM.totalViews > 0
                          ? Math.round((dViews / bM.totalViews) * 1000) / 10
                          : aM.totalViews > 0
                            ? 100
                            : null;
                      return (
                        <tr key={m}>
                          <td>
                            <span className="rp-tag-date font-bold">
                              Tháng {String(m).padStart(2, "0")}
                            </span>
                          </td>
                          <td style={{ textAlign: "right", color: "#64748b" }}>{bM.totalArticles}</td>
                          <td style={{ textAlign: "right", color: "#64748b" }}>
                            {bM.totalViews.toLocaleString("vi-VN")}
                          </td>
                          <td style={{ textAlign: "right", fontWeight: 700 }}>{aM.totalArticles}</td>
                          <td style={{ textAlign: "right", fontWeight: 700, color: "#1e40af" }}>
                            {aM.totalViews.toLocaleString("vi-VN")}
                          </td>
                          <td style={{ textAlign: "right" }}>
                            {dArt >= 0 ? `+${dArt}` : dArt}
                          </td>
                          <td style={{ textAlign: "right" }}>
                            {dViews >= 0
                              ? `+${dViews.toLocaleString("vi-VN")}`
                              : dViews.toLocaleString("vi-VN")}
                          </td>
                          <td style={{ textAlign: "center" }}>
                            {pctYoy !== null ? (
                              <span className={`rp-growth-badge ${pctYoy >= 0 ? "growth-up" : "growth-down"}`}>
                                {pctYoy >= 0 ? `+${pctYoy}%` : `${pctYoy}%`}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )
      ) : (
        <>
      {/* ── VALIDATION WARNING IF < 2 MONTHS ── */}
      {activeSelectedKeys.length < 2 ? (
        <div className="rp-compare-empty-alert">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <div>
            <h4 className="rp-compare-alert-title">Hai mốc đang trùng nhau hoặc chưa đủ 2 tháng</h4>
            <p className="rp-compare-alert-desc">
              Vui lòng chọn hai tháng khác nhau ở trên để hiển thị phân tích đối đầu và bảng tăng trưởng.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* ── SMART EXECUTIVE INSIGHTS BANNER ── */}
          {smartInsights && (
            <div className="rp-smart-insights-card">
              <div className="rp-insights-header">
                <div className="rp-insights-title">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                  </svg>
                  <span>Nhận định Hiệu suất Trọng tâm</span>
                </div>
                <span className="rp-insights-tag">
                  Đối chiếu: {comparisonData[0].shortLabel} &rarr; {comparisonData[comparisonData.length - 1].shortLabel}
                </span>
              </div>

              <div className="rp-insights-grid">
                {h2hInsight ? (
                  <>
                    <div className="rp-insight-point">
                      <span className="rp-insight-bullet">&bull;</span>
                      <div>
                        <strong>Lưu lượng lượt xem: </strong>
                        {h2hInsight.metricA.label} đạt <strong>{h2hInsight.metricA.totalViews.toLocaleString("vi-VN")}</strong> lượt xem
                        {h2hInsight.pctViews !== null && (
                          <span className={`rp-insight-growth ${h2hInsight.pctViews >= 0 ? "up" : "down"}`}>
                            {" "}({h2hInsight.pctViews >= 0 ? "+" : ""}{h2hInsight.pctViews}% so với {h2hInsight.metricB.label})
                          </span>
                        )}.
                      </div>
                    </div>
                    <div className="rp-insight-point">
                      <span className="rp-insight-bullet">&bull;</span>
                      <div>
                        <strong>Sản lượng tin bài: </strong>
                        Xuất bản <strong>{h2hInsight.metricA.totalArticles}</strong> bài viết
                        {h2hInsight.pctArticles !== null && (
                          <span className={`rp-insight-growth ${h2hInsight.pctArticles >= 0 ? "up" : "down"}`}>
                            {" "}({h2hInsight.diffArticles >= 0 ? `+${h2hInsight.diffArticles}` : h2hInsight.diffArticles} bài, {h2hInsight.pctArticles >= 0 ? "+" : ""}{h2hInsight.pctArticles}%)
                          </span>
                        )}
                        {", gồm "}
                        {h2hInsight.metricA.countNews} Tin &bull; {h2hInsight.metricA.countNotify} Thông báo &bull; {h2hInsight.metricA.countResearch} NCKH &bull; {h2hInsight.metricA.countCoop} Hợp tác.
                      </div>
                    </div>
                    {h2hInsight.metricA.topArticle && (
                      <div className="rp-insight-point">
                        <span className="rp-insight-bullet">&bull;</span>
                        <div>
                          <strong>Bài viết lan tỏa tốt nhất: </strong>
                          &ldquo;{h2hInsight.metricA.topArticle.title}&rdquo; với <strong>{(h2hInsight.metricA.topArticle.views || 0).toLocaleString("vi-VN")}</strong> lượt xem.
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="rp-insight-point">
                      <span className="rp-insight-bullet">&bull;</span>
                      <div>
                        Tổng lưu lượng giai đoạn {comparisonData.length} tháng đạt <strong>{aggregateMetrics.totalViews.toLocaleString("vi-VN")}</strong> lượt xem qua <strong>{aggregateMetrics.totalArticles}</strong> bài viết (Trung bình ~{aggregateMetrics.avgViews.toLocaleString("vi-VN")} lượt/bài).
                      </div>
                    </div>
                    {aggregateMetrics.peakMonth && (
                      <div className="rp-insight-point">
                        <span className="rp-insight-bullet">&bull;</span>
                        <div>
                          Tháng đạt đỉnh lưu lượng là <strong>{aggregateMetrics.peakMonth.label}</strong> với <strong>{aggregateMetrics.peakMonth.totalViews.toLocaleString("vi-VN")}</strong> lượt xem.
                        </div>
                      </div>
                    )}
                    {aggregateMetrics.overallGrowth !== null && (
                      <div className="rp-insight-point">
                        <span className="rp-insight-bullet">&bull;</span>
                        <div>
                          Xu hướng tăng trưởng từ kỳ đầu ({comparisonData[0].shortLabel}) đến kỳ cuối ({comparisonData[comparisonData.length - 1].shortLabel}) biến động <strong>{aggregateMetrics.overallGrowth >= 0 ? "+" : ""}{aggregateMetrics.overallGrowth}%</strong>.
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* ── HEAD-TO-HEAD DIRECT COMPARISON TABLE (WHEN H2H MODE) ── */}
          {compareMode === "head_to_head" && h2hInsight && (
            <div className="rp-card">
              <div className="rp-card-header">
                <h3 className="rp-card-title">Bảng So sánh Đối đầu ({h2hInsight.metricA.shortLabel} vs {h2hInsight.metricB.shortLabel})</h3>
              </div>

              <div className="rp-table-wrapper">
                <table className="rp-table rp-h2h-table">
                  <thead>
                    <tr>
                      <th style={{ width: "220px" }}>Chỉ số Hiệu suất</th>
                      <th style={{ textAlign: "right", width: "160px" }}>{h2hInsight.metricA.label}</th>
                      <th style={{ textAlign: "right", width: "160px" }}>{h2hInsight.metricB.label}</th>
                      <th style={{ textAlign: "center", width: "150px" }}>Chênh lệch (&Delta;)</th>
                      <th>Nhận định</th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Row 1: Tổng bài viết */}
                    <tr>
                      <td className="font-semibold text-slate-800">Tổng sản lượng tin bài</td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>{h2hInsight.metricA.totalArticles} bài</td>
                      <td style={{ textAlign: "right", color: "#64748b" }}>{h2hInsight.metricB.totalArticles} bài</td>
                      <td style={{ textAlign: "center" }}>
                        <span className={`rp-diff-badge ${h2hInsight.diffArticles >= 0 ? "up" : "down"}`}>
                          {h2hInsight.diffArticles >= 0 ? `+${h2hInsight.diffArticles}` : h2hInsight.diffArticles} bài
                        </span>
                      </td>
                      <td className="text-sm text-slate-600">
                        {h2hInsight.pctArticles !== null ? `${h2hInsight.pctArticles >= 0 ? "Tăng +" : "Giảm "}${h2hInsight.pctArticles}%` : "—"}
                      </td>
                    </tr>

                    {/* Row 2: Cơ cấu chi tiết */}
                    <tr>
                      <td className="text-slate-700 pl-4">└ Tin tức</td>
                      <td style={{ textAlign: "right" }}>{h2hInsight.metricA.countNews}</td>
                      <td style={{ textAlign: "right", color: "#64748b" }}>{h2hInsight.metricB.countNews}</td>
                      <td style={{ textAlign: "center" }}>
                        <span className="text-xs font-semibold text-slate-600">
                          {h2hInsight.metricA.countNews - h2hInsight.metricB.countNews >= 0 ? `+${h2hInsight.metricA.countNews - h2hInsight.metricB.countNews}` : h2hInsight.metricA.countNews - h2hInsight.metricB.countNews}
                        </span>
                      </td>
                      <td className="text-xs text-slate-500">Phản ánh hoạt động chung</td>
                    </tr>
                    <tr>
                      <td className="text-slate-700 pl-4">└ Thông báo</td>
                      <td style={{ textAlign: "right" }}>{h2hInsight.metricA.countNotify}</td>
                      <td style={{ textAlign: "right", color: "#64748b" }}>{h2hInsight.metricB.countNotify}</td>
                      <td style={{ textAlign: "center" }}>
                        <span className="text-xs font-semibold text-slate-600">
                          {h2hInsight.metricA.countNotify - h2hInsight.metricB.countNotify >= 0 ? `+${h2hInsight.metricA.countNotify - h2hInsight.metricB.countNotify}` : h2hInsight.metricA.countNotify - h2hInsight.metricB.countNotify}
                        </span>
                      </td>
                      <td className="text-xs text-slate-500">Thông tin đào tạo &amp; khảo thí</td>
                    </tr>
                    <tr>
                      <td className="text-slate-700 pl-4">└ Nghiên cứu &amp; ĐMST</td>
                      <td style={{ textAlign: "right" }}>{h2hInsight.metricA.countResearch}</td>
                      <td style={{ textAlign: "right", color: "#64748b" }}>{h2hInsight.metricB.countResearch}</td>
                      <td style={{ textAlign: "center" }}>
                        <span className="text-xs font-semibold text-slate-600">
                          {h2hInsight.metricA.countResearch - h2hInsight.metricB.countResearch >= 0 ? `+${h2hInsight.metricA.countResearch - h2hInsight.metricB.countResearch}` : h2hInsight.metricA.countResearch - h2hInsight.metricB.countResearch}
                        </span>
                      </td>
                      <td className="text-xs text-slate-500">Khoa học công nghệ &amp; Đổi mới</td>
                    </tr>
                    <tr>
                      <td className="text-slate-700 pl-4">└ Hợp tác Doanh nghiệp</td>
                      <td style={{ textAlign: "right" }}>{h2hInsight.metricA.countCoop}</td>
                      <td style={{ textAlign: "right", color: "#64748b" }}>{h2hInsight.metricB.countCoop}</td>
                      <td style={{ textAlign: "center" }}>
                        <span className="text-xs font-semibold text-slate-600">
                          {h2hInsight.metricA.countCoop - h2hInsight.metricB.countCoop >= 0 ? `+${h2hInsight.metricA.countCoop - h2hInsight.metricB.countCoop}` : h2hInsight.metricA.countCoop - h2hInsight.metricB.countCoop}
                        </span>
                      </td>
                      <td className="text-xs text-slate-500">Doanh nghiệp &amp; Quốc tế</td>
                    </tr>

                    {/* Row 3: Tổng lượt xem */}
                    <tr className="bg-slate-50 font-semibold">
                      <td className="text-slate-900">Tổng lượt xem cổng tin</td>
                      <td style={{ textAlign: "right", color: "#1e40af", fontSize: "14px" }}>
                        {h2hInsight.metricA.totalViews.toLocaleString("vi-VN")}
                      </td>
                      <td style={{ textAlign: "right", color: "#64748b" }}>
                        {h2hInsight.metricB.totalViews.toLocaleString("vi-VN")}
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <span className={`rp-diff-badge ${h2hInsight.diffViews >= 0 ? "up" : "down"}`}>
                          {h2hInsight.diffViews >= 0 ? `+${h2hInsight.diffViews.toLocaleString("vi-VN")}` : h2hInsight.diffViews.toLocaleString("vi-VN")}
                        </span>
                      </td>
                      <td>
                        <span className={`rp-growth-badge ${h2hInsight.pctViews !== null && h2hInsight.pctViews >= 0 ? "growth-up" : "growth-down"}`}>
                          {h2hInsight.pctViews !== null ? `${h2hInsight.pctViews >= 0 ? "+" : ""}${h2hInsight.pctViews}%` : "—"}
                        </span>
                      </td>
                    </tr>

                    {/* Row 4: Lượt xem trung bình */}
                    <tr>
                      <td className="text-slate-800">Lượt xem trung bình / bài</td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>
                        ~{h2hInsight.metricA.avgViews.toLocaleString("vi-VN")}
                      </td>
                      <td style={{ textAlign: "right", color: "#64748b" }}>
                        ~{h2hInsight.metricB.avgViews.toLocaleString("vi-VN")}
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <span className="text-xs font-semibold text-slate-700">
                          {h2hInsight.metricA.avgViews - h2hInsight.metricB.avgViews >= 0 ? `+${h2hInsight.metricA.avgViews - h2hInsight.metricB.avgViews}` : h2hInsight.metricA.avgViews - h2hInsight.metricB.avgViews}
                        </span>
                      </td>
                      <td className="text-xs text-slate-600">Độ lan tỏa trung bình</td>
                    </tr>

                    {/* Row 5: Bài xem nhiều nhất */}
                    <tr>
                      <td className="text-slate-800">Bài viết xem nhiều nhất</td>
                      <td style={{ textAlign: "right" }}>
                        {h2hInsight.metricA.topArticle ? (
                          <div className="text-xs text-right">
                            <span className="font-semibold text-blue-700 block truncate max-w-[150px] ml-auto" title={h2hInsight.metricA.topArticle.title}>
                              {h2hInsight.metricA.topArticle.title}
                            </span>
                            <span className="text-slate-500">{(h2hInsight.metricA.topArticle.views || 0).toLocaleString("vi-VN")} lượt</span>
                          </div>
                        ) : "—"}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        {h2hInsight.metricB.topArticle ? (
                          <div className="text-xs text-right text-slate-500">
                            <span className="block truncate max-w-[150px] ml-auto" title={h2hInsight.metricB.topArticle.title}>
                              {h2hInsight.metricB.topArticle.title}
                            </span>
                            <span>{(h2hInsight.metricB.topArticle.views || 0).toLocaleString("vi-VN")} lượt</span>
                          </div>
                        ) : "—"}
                      </td>
                      <td style={{ textAlign: "center" }}>—</td>
                      <td className="text-xs text-slate-500">Tiêu điểm truyền thông</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── CHARTS SECTION ── */}
          <div className="rp-card">
            <div className="rp-card-header">
              <h3 className="rp-card-title">Biểu đồ Diễn biến Hiệu suất</h3>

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

            {/* Legend */}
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

            {/* Responsive Chart Container */}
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
                              <div style={{ flex: d.countNews, background: "#2563eb" }} />
                            )}
                            {d.countNotify > 0 && (
                              <div style={{ flex: d.countNotify, background: "#d97706" }} />
                            )}
                            {d.countResearch > 0 && (
                              <div style={{ flex: d.countResearch, background: "#059669" }} />
                            )}
                            {d.countCoop > 0 && (
                              <div style={{ flex: d.countCoop, background: "#7c3aed" }} />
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

          {/* ── DETAILED MATRIX TABLE ── */}
          <div className="rp-card">
            <div className="rp-card-header">
              <h3 className="rp-card-title">Bảng Dữ liệu Đối chiếu Chi tiết</h3>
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
                        {sanitizePublicHttpUrl(d.topArticle?.link || "") ? (
                          <a
                            href={sanitizePublicHttpUrl(d.topArticle?.link || "")}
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

          {/* ── COLLAPSIBLE SUMMARY PREVIEW DRAWER ── */}
          <div className="rp-card">
            <div
              className="rp-card-header cursor-pointer select-none"
              onClick={() => setShowSummaryDrawer(!showSummaryDrawer)}
            >
              <div>
                <h3 className="rp-card-title flex items-center gap-2">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                  </svg>
                  <span>Văn bản Tóm lược Hành chính Nạp Báo cáo</span>
                </h3>
                <p className="rp-card-desc">
                  {showSummaryDrawer ? "Bấm để thu gọn đoạn văn phân tích." : "Bấm để mở rộng xem trước và chỉnh sửa văn bản."}
                </p>
              </div>
              <div className="rp-card-actions">
                <button
                  type="button"
                  className="rp-btn-sm rp-btn-primary"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCopySummary();
                  }}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <span>Sao chép đoạn văn</span>
                </button>
              </div>
            </div>

            {showSummaryDrawer && (
              <div className="p-4 pt-0">
                <textarea
                  className="rp-textarea"
                  rows={9}
                  value={generatedSummaryText}
                  readOnly
                  placeholder="Đang phân tích dữ liệu đối chiếu..."
                />
              </div>
            )}
          </div>
        </>
      )}
        </>
      )}
    </div>
  );
}
