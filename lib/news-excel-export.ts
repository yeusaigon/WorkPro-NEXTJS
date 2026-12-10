import ExcelJS from "exceljs";

export interface ComparisonExcelMetric {
  key: string;
  year: number;
  month: number;
  label: string;
  shortLabel: string;
  totalArticles: number;
  countNews: number;
  countNotify: number;
  countResearch: number;
  countCoop: number;
  totalViews: number;
  avgViews: number;
  topArticle: {
    title: string;
    views?: number;
    link?: string;
  } | null;
  viewsGrowth: number | null;
}

export interface NewsItemExcel {
  id: string;
  title: string;
  date: string;
  display_date: string;
  link: string;
  type_label: string;
  views?: number;
  category?: string;
  scenario_name?: string;
}

/**
 * Trigger browser file download from Blob
 */
function downloadBlob(buffer: ArrayBuffer, fileName: string) {
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const BORDER_THIN: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

/**
 * 1. Export Multi-Month Comparison Report to Excel (.xlsx) with Professional Styling
 */
export async function exportComparisonExcel(
  comparisonData: ComparisonExcelMetric[],
  aggregateMetrics: {
    totalArticles: number;
    totalViews: number;
    avgViews: number;
    overallGrowth: number | null;
  }
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Trung tâm Thông tin và Truyền thông - ICC IUH";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet("Đối chiếu hiệu suất", {
    views: [{ showGridLines: true }],
  });

  // Setup column widths
  worksheet.columns = [
    { key: "stt", width: 7 },
    { key: "month", width: 17 },
    { key: "totalArticles", width: 14 },
    { key: "news", width: 11 },
    { key: "notify", width: 13 },
    { key: "research", width: 14 },
    { key: "coop", width: 14 },
    { key: "totalViews", width: 18 },
    { key: "avgViews", width: 18 },
    { key: "growth", width: 16 },
    { key: "topTitle", width: 42 },
    { key: "topViews", width: 16 },
    { key: "topLink", width: 35 },
  ];

  // ── ROW 1: Agency Title
  worksheet.mergeCells("A1:M1");
  const cellA1 = worksheet.getCell("A1");
  cellA1.value = "TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP. HỒ CHÍ MINH - TRUNG TÂM THÔNG TIN VÀ TRUYỀN THÔNG (ICC)";
  cellA1.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF1E3A8A" } };
  cellA1.alignment = { horizontal: "center", vertical: "middle" };
  worksheet.getRow(1).height = 22;

  // ── ROW 2: Report Title
  worksheet.mergeCells("A2:M2");
  const cellA2 = worksheet.getCell("A2");
  cellA2.value = "BÁO CÁO ĐỐI CHIẾU HIỆU SUẤT TRUYỀN THÔNG WEBSITE IUH";
  cellA2.font = { name: "Arial", size: 14, bold: true, color: { argb: "FF1E3A8A" } };
  cellA2.alignment = { horizontal: "center", vertical: "middle" };
  worksheet.getRow(2).height = 28;

  // ── ROW 3: Subtitle / Metadata
  const firstM = comparisonData[0]?.label || "";
  const lastM = comparisonData[comparisonData.length - 1]?.label || "";
  const exportDate = new Date().toLocaleDateString("vi-VN");

  worksheet.mergeCells("A3:M3");
  const cellA3 = worksheet.getCell("A3");
  cellA3.value = `Giai đoạn: ${firstM} – ${lastM} (${comparisonData.length} kỳ đối chiếu) | Xuất ngày: ${exportDate} | Nguồn: iuh.edu.vn`;
  cellA3.font = { name: "Arial", size: 10, italic: true, color: { argb: "FF64748B" } };
  cellA3.alignment = { horizontal: "center", vertical: "middle" };
  worksheet.getRow(3).height = 20;

  // Empty separator
  worksheet.getRow(4).height = 8;

  // ── ROW 5: Table Headers
  const headerRow = worksheet.getRow(5);
  headerRow.values = [
    "STT",
    "Tháng / Năm",
    "Tổng số bài",
    "Tin tức",
    "Thông báo",
    "Nghiên cứu",
    "Hợp tác",
    "Tổng lượt xem",
    "Lượt xem TB",
    "Tăng trưởng",
    "Bài viết xem nhiều nhất",
    "Lượt xem top",
    "Liên kết bài top",
  ];
  headerRow.height = 26;

  headerRow.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E3A8A" }, // Deep IUH Navy
    };
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = BORDER_THIN;
  });

  // ── DATA ROWS
  let totalNews = 0;
  let totalNotify = 0;
  let totalResearch = 0;
  let totalCoop = 0;

  comparisonData.forEach((d, idx) => {
    totalNews += d.countNews;
    totalNotify += d.countNotify;
    totalResearch += d.countResearch;
    totalCoop += d.countCoop;

    const rowIdx = 6 + idx;
    const isEven = idx % 2 === 1;
    const row = worksheet.getRow(rowIdx);

    const growthVal =
      d.viewsGrowth !== null ? `${d.viewsGrowth >= 0 ? "+" : ""}${d.viewsGrowth}%` : "Kỳ cơ sở";

    row.values = [
      idx + 1,
      d.label,
      d.totalArticles,
      d.countNews,
      d.countNotify,
      d.countResearch,
      d.countCoop,
      d.totalViews,
      d.avgViews,
      growthVal,
      d.topArticle?.title || "—",
      d.topArticle?.views || 0,
      d.topArticle?.link || "",
    ];
    row.height = 22;

    const rowBg = isEven ? "FFF8FAFC" : "FFFFFFFF";

    row.eachCell((cell, colNum) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: rowBg } };
      cell.border = BORDER_THIN;
      cell.font = { name: "Arial", size: 10, color: { argb: "FF0F172A" } };

      // STT & Month
      if (colNum === 1 || colNum === 2) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
        if (colNum === 2) cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF0F172A" } };
      }
      // Count & View Numbers
      else if (colNum >= 3 && colNum <= 9) {
        cell.alignment = { horizontal: "right", vertical: "middle" };
        cell.numFmt = "#,##0";
        if (colNum === 8) {
          cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF1E40AF" } };
        }
      }
      // Growth %
      else if (colNum === 10) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
        if (d.viewsGrowth !== null) {
          cell.font = {
            name: "Arial",
            size: 10,
            bold: true,
            color: { argb: d.viewsGrowth >= 0 ? "FF15803D" : "FFB91C1C" },
          };
        }
      }
      // Top Article Title
      else if (colNum === 11) {
        cell.alignment = { horizontal: "left", vertical: "middle" };
      }
      // Top Views
      else if (colNum === 12) {
        cell.alignment = { horizontal: "right", vertical: "middle" };
        cell.numFmt = "#,##0";
      }
      // Link
      else if (colNum === 13) {
        cell.alignment = { horizontal: "left", vertical: "middle" };
        if (cell.value) {
          cell.font = { name: "Arial", size: 9, color: { argb: "FF2563EB" }, underline: true };
        }
      }
    });
  });

  // ── SUMMARY / TOTAL ROW
  const totalRowIdx = 6 + comparisonData.length;
  const totalRow = worksheet.getRow(totalRowIdx);
  totalRow.height = 26;

  worksheet.mergeCells(`A${totalRowIdx}:B${totalRowIdx}`);
  const totalLabelCell = worksheet.getCell(`A${totalRowIdx}`);
  totalLabelCell.value = "TỔNG CỘNG TOÀN KỲ";

  totalRow.getCell(3).value = aggregateMetrics.totalArticles;
  totalRow.getCell(4).value = totalNews;
  totalRow.getCell(5).value = totalNotify;
  totalRow.getCell(6).value = totalResearch;
  totalRow.getCell(7).value = totalCoop;
  totalRow.getCell(8).value = aggregateMetrics.totalViews;
  totalRow.getCell(9).value = aggregateMetrics.avgViews;
  totalRow.getCell(10).value =
    aggregateMetrics.overallGrowth !== null
      ? `${aggregateMetrics.overallGrowth >= 0 ? "+" : ""}${aggregateMetrics.overallGrowth}%`
      : "—";

  totalRow.eachCell((cell, colNum) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFEFF6FF" }, // Light Blue highlight
    };
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF1E3A8A" } };
    cell.border = {
      top: { style: "thin", color: { argb: "FF1E3A8A" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "double", color: { argb: "FF1E3A8A" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    };

    if (colNum === 1) {
      cell.alignment = { horizontal: "center", vertical: "middle" };
    } else if (colNum >= 3 && colNum <= 9) {
      cell.alignment = { horizontal: "right", vertical: "middle" };
      cell.numFmt = "#,##0";
    } else if (colNum === 10) {
      cell.alignment = { horizontal: "center", vertical: "middle" };
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const timestamp = new Date().toISOString().slice(0, 10);
  downloadBlob(buffer, `Bao_cao_so_sanh_hieu_suat_website_IUH_${timestamp}.xlsx`);
}

/**
 * 2. Export Monthly News Articles List to Excel (.xlsx) with Professional Styling
 */
export async function exportNewsListExcel(
  items: NewsItemExcel[],
  month: number,
  year: number
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Trung tâm Thông tin và Truyền thông - ICC IUH";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet(
    month === 0 ? `Tin bài Năm ${year}` : `Tin bài T${month}-${year}`,
    {
      views: [{ showGridLines: true }],
    }
  );

  worksheet.columns = [
    { key: "stt", width: 7 },
    { key: "date", width: 14 },
    { key: "type", width: 14 },
    { key: "title", width: 50 },
    { key: "views", width: 16 },
    { key: "category", width: 22 },
    { key: "scenario", width: 25 },
    { key: "link", width: 40 },
  ];

  // ── ROW 1: Agency Title
  worksheet.mergeCells("A1:H1");
  const cellA1 = worksheet.getCell("A1");
  cellA1.value = "TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP. HỒ CHÍ MINH - TRUNG TÂM THÔNG TIN VÀ TRUYỀN THÔNG (ICC)";
  cellA1.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF1E3A8A" } };
  cellA1.alignment = { horizontal: "center", vertical: "middle" };
  worksheet.getRow(1).height = 20;

  // ── ROW 2: Report Title
  worksheet.mergeCells("A2:H2");
  const cellA2 = worksheet.getCell("A2");
  cellA2.value =
    month === 0
      ? `DANH SÁCH BÀI VIẾT CỔNG THÔNG TIN IUH - NĂM ${year}`
      : `DANH SÁCH BÀI VIẾT CỔNG THÔNG TIN IUH - THÁNG ${month}/${year}`;
  cellA2.font = { name: "Arial", size: 14, bold: true, color: { argb: "FF1E3A8A" } };
  cellA2.alignment = { horizontal: "center", vertical: "middle" };
  worksheet.getRow(2).height = 26;

  // ── ROW 3: Subtitle
  const totalViews = items.reduce((sum, it) => sum + (it.views || 0), 0);
  worksheet.mergeCells("A3:H3");
  const cellA3 = worksheet.getCell("A3");
  cellA3.value = `Tổng sản lượng: ${items.length} bài viết | Tổng lượt xem: ${totalViews.toLocaleString("vi-VN")} lượt | Xuất ngày: ${new Date().toLocaleDateString("vi-VN")}`;
  cellA3.font = { name: "Arial", size: 10, italic: true, color: { argb: "FF64748B" } };
  cellA3.alignment = { horizontal: "center", vertical: "middle" };
  worksheet.getRow(3).height = 18;

  // Empty row
  worksheet.getRow(4).height = 8;

  // ── ROW 5: Table Header
  const headerRow = worksheet.getRow(5);
  headerRow.values = [
    "STT",
    "Ngày đăng",
    "Phân loại",
    "Tiêu đề bài viết",
    "Lượt xem",
    "Trụ cột phát triển",
    "Kịch bản",
    "Liên kết bài viết",
  ];
  headerRow.height = 25;

  headerRow.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E3A8A" },
    };
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = BORDER_THIN;
  });

  // ── DATA ROWS
  items.forEach((item, idx) => {
    const rowIdx = 6 + idx;
    const isEven = idx % 2 === 1;
    const row = worksheet.getRow(rowIdx);

    row.values = [
      idx + 1,
      item.display_date,
      item.type_label,
      item.title,
      item.views || 0,
      item.category || "Chung",
      item.scenario_name || "",
      item.link,
    ];
    row.height = 22;

    const rowBg = isEven ? "FFF8FAFC" : "FFFFFFFF";

    row.eachCell((cell, colNum) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: rowBg } };
      cell.border = BORDER_THIN;
      cell.font = { name: "Arial", size: 10, color: { argb: "FF0F172A" } };

      if (colNum === 1) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      } else if (colNum === 2 || colNum === 3) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      } else if (colNum === 4) {
        cell.alignment = { horizontal: "left", vertical: "middle" };
      } else if (colNum === 5) {
        cell.alignment = { horizontal: "right", vertical: "middle" };
        cell.numFmt = "#,##0";
        cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF1D4ED8" } };
      } else if (colNum === 6 || colNum === 7) {
        cell.alignment = { horizontal: "left", vertical: "middle" };
      } else if (colNum === 8) {
        cell.alignment = { horizontal: "left", vertical: "middle" };
        cell.font = { name: "Arial", size: 9, color: { argb: "FF2563EB" }, underline: true };
      }
    });
  });

  // ── TOTAL ROW
  const totalRowIdx = 6 + items.length;
  const totalRow = worksheet.getRow(totalRowIdx);
  totalRow.height = 25;

  worksheet.mergeCells(`A${totalRowIdx}:D${totalRowIdx}`);
  const totalLabelCell = worksheet.getCell(`A${totalRowIdx}`);
  totalLabelCell.value =
    month === 0
      ? `TỔNG CỘNG NĂM ${year} (${items.length} BÀI VIẾT)`
      : `TỔNG CỘNG THÁNG ${month}/${year} (${items.length} BÀI VIẾT)`;

  totalRow.getCell(5).value = totalViews;

  totalRow.eachCell((cell, colNum) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFEFF6FF" },
    };
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF1E3A8A" } };
    cell.border = {
      top: { style: "thin", color: { argb: "FF1E3A8A" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "double", color: { argb: "FF1E3A8A" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    };

    if (colNum === 1) {
      cell.alignment = { horizontal: "center", vertical: "middle" };
    } else if (colNum === 5) {
      cell.alignment = { horizontal: "right", vertical: "middle" };
      cell.numFmt = "#,##0";
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const fileName =
    month === 0
      ? `Danh_sach_tin_bai_Website_IUH_Nam_${year}.xlsx`
      : `Danh_sach_tin_bai_Website_IUH_T${month}_${year}.xlsx`;
  downloadBlob(buffer, fileName);
}

/**
 * 3. Export Executive Director Specialized Multi-Sheet Report (.xlsx)
 */
export async function exportDirectorExecutiveExcel(
  items: NewsItemExcel[],
  month: number,
  year: number,
  prevMonthItems?: NewsItemExcel[]
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Giám đốc Truyền thông - Trung tâm Thông tin và Truyền thông ICC IUH";
  workbook.created = new Date();

  // Calculations
  const totalArticles = items.length;
  const totalViews = items.reduce((sum, it) => sum + (it.views || 0), 0);
  const avgViews = totalArticles > 0 ? Math.round(totalViews / totalArticles) : 0;

  const prevTotalViews = (prevMonthItems || []).reduce((sum, it) => sum + (it.views || 0), 0);
  const viewsGrowth = prevTotalViews > 0 ? Math.round(((totalViews - prevTotalViews) / prevTotalViews) * 1000) / 10 : null;

  // Channel breakdown
  const newsItems = items.filter((i) => i.type_label.includes("Tin") || (i as any).type === "tin_tuc");
  const notifyItems = items.filter((i) => i.type_label.includes("Thông báo") || (i as any).type === "thong_bao");
  const researchItems = items.filter((i) => i.type_label.includes("Nghiên cứu") || (i as any).type === "nghien_cuu");
  const coopItems = items.filter((i) => i.type_label.includes("Hợp tác") || (i as any).type === "hop_tac");

  // Pillar breakdown
  const pillarStatsMap = new Map<string, { count: number; views: number }>();
  items.forEach((it) => {
    const cat = it.category || "Chưa phân loại";
    const curr = pillarStatsMap.get(cat) || { count: 0, views: 0 };
    curr.count += 1;
    curr.views += it.views || 0;
    pillarStatsMap.set(cat, curr);
  });
  const sortedPillars = Array.from(pillarStatsMap.entries())
    .map(([pillar, stat]) => ({
      pillar,
      count: stat.count,
      pctCount: totalArticles > 0 ? Math.round((stat.count / totalArticles) * 100) : 0,
      views: stat.views,
      avgViews: stat.count > 0 ? Math.round(stat.views / stat.count) : 0,
    }))
    .sort((a, b) => b.views - a.views);

  // Top Viral
  const sortedByViews = [...items].sort((a, b) => (b.views || 0) - (a.views || 0));
  const top10Articles = sortedByViews.slice(0, 10);
  const viralCount = items.filter((i) => (i.views || 0) >= 3000).length;

  // ──── SHEET 1: Dashboard Điều hành ────
  const ws1 = workbook.addWorksheet("Dashboard Điều hành", { views: [{ showGridLines: true }] });
  ws1.columns = [
    { width: 6 },
    { width: 38 },
    { width: 16 },
    { width: 14 },
    { width: 20 },
    { width: 18 },
    { width: 24 },
  ];

  // Header Banner
  ws1.mergeCells("A1:G1");
  const c1 = ws1.getCell("A1");
  c1.value = "TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP. HỒ CHÍ MINH - TRUNG TÂM THÔNG TIN VÀ TRUYỀN THÔNG (ICC)";
  c1.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF1E3A8A" } };
  c1.alignment = { horizontal: "center", vertical: "middle" };
  ws1.getRow(1).height = 22;

  ws1.mergeCells("A2:G2");
  const c2 = ws1.getCell("A2");
  c2.value =
    month === 0
      ? `BÁO CÁO ĐẶC THÙ ĐIỀU HÀNH TRUYỀN THÔNG WEBSITE IUH - NĂM ${year}`
      : `BÁO CÁO ĐẶC THÙ ĐIỀU HÀNH TRUYỀN THÔNG WEBSITE IUH - THÁNG ${month}/${year}`;
  c2.font = { name: "Arial", size: 14, bold: true, color: { argb: "FF1E3A8A" } };
  c2.alignment = { horizontal: "center", vertical: "middle" };
  ws1.getRow(2).height = 28;

  ws1.mergeCells("A3:G3");
  const c3 = ws1.getCell("A3");
  c3.value = `Chuyên mục: Giám đốc Truyền thông | Xuất ngày: ${new Date().toLocaleDateString("vi-VN")} | Nguồn: iuh.edu.vn`;
  c3.font = { name: "Arial", size: 10, italic: true, color: { argb: "FF64748B" } };
  c3.alignment = { horizontal: "center", vertical: "middle" };
  ws1.getRow(3).height = 20;

  // Table I: Macro KPIs
  ws1.mergeCells("A5:G5");
  const sec1 = ws1.getCell("A5");
  sec1.value = "I. CHỈ SỐ TRUYỀN THÔNG TRỌNG YẾU (MACRO KPIS)";
  sec1.font = { name: "Arial", size: 11, bold: true, color: { argb: "FF1E3A8A" } };
  ws1.getRow(5).height = 24;

  const kpiHeaders = [
    "STT",
    "Chỉ số",
    "Giá trị kỳ này",
    "Tỷ lệ",
    month === 0 ? `Năm ${year - 1}` : "Kỳ trước",
    month === 0 ? "Tăng trưởng YoY" : "Tăng trưởng MoM",
    "Đánh giá hiệu suất",
  ];
  const hRow6 = ws1.getRow(6);
  hRow6.values = kpiHeaders;
  hRow6.height = 24;
  hRow6.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = BORDER_THIN;
  });

  const kpiData = [
    [1, "Tổng sản lượng bài viết xuất bản", totalArticles, "100%", prevMonthItems ? prevMonthItems.length : "—", "—", "Đảm bảo tần suất thông tin"],
    [2, "Tổng lượt xem toàn cổng thông tin", totalViews, "—", prevTotalViews > 0 ? prevTotalViews : "—", viewsGrowth !== null ? `${viewsGrowth >= 0 ? "+" : ""}${viewsGrowth}%` : "Cơ sở", viewsGrowth !== null && viewsGrowth >= 0 ? "Tăng trưởng tích cực" : "Duy trì ổn định"],
    [3, "Hiệu suất tiếp cận trung bình", avgViews, "lượt/bài", "—", "—", avgViews >= 5000 ? "Sức hút vượt trội (> 5k)" : "Độ lan tỏa đạt chuẩn"],
    [4, "Bài viết lan tỏa cao (> 3.000 lượt)", viralCount, `${totalArticles > 0 ? Math.round((viralCount / totalArticles) * 100) : 0}%`, "—", "—", "Tác động thương hiệu tốt"],
  ];

  kpiData.forEach((row, i) => {
    const r = ws1.getRow(7 + i);
    r.values = row;
    r.height = 22;
    r.eachCell((cell, col) => {
      cell.border = BORDER_THIN;
      cell.font = { name: "Arial", size: 10 };
      if (col === 1 || col === 4 || col === 6) cell.alignment = { horizontal: "center", vertical: "middle" };
      else if (col === 3 || col === 5) {
        cell.alignment = { horizontal: "right", vertical: "middle" };
        if (typeof cell.value === "number") cell.numFmt = "#,##0";
      } else cell.alignment = { horizontal: "left", vertical: "middle" };
    });
  });

  // Table II: 4 Channels
  const chStart = 12;
  ws1.mergeCells(`A${chStart}:G${chStart}`);
  const sec2 = ws1.getCell(`A${chStart}`);
  sec2.value = "II. CƠ CẤU 4 NHÓM KÊNH TRUYỀN THÔNG TÁC NGHIỆP";
  sec2.font = { name: "Arial", size: 11, bold: true, color: { argb: "FF1E3A8A" } };
  ws1.getRow(chStart).height = 24;

  const chHeaderRow = ws1.getRow(chStart + 1);
  chHeaderRow.values = ["STT", "Kênh truyền thông", "Số bài", "Tỷ trọng (%)", "Tổng lượt xem", "TB / Bài", "Đánh giá chiến lược"];
  chHeaderRow.height = 24;
  chHeaderRow.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    c.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
    c.border = BORDER_THIN;
  });

  const channelsData = [
    [1, "Tin tức Hoạt động Nhà trường", newsItems.length, `${totalArticles > 0 ? Math.round((newsItems.length / totalArticles) * 100) : 0}%`, newsItems.reduce((s, i) => s + (i.views || 0), 0), newsItems.length > 0 ? Math.round(newsItems.reduce((s, i) => s + (i.views || 0), 0) / newsItems.length) : 0, "Dòng tin chủ lực"],
    [2, "Thông báo Chỉ đạo & Quyền lợi SV", notifyItems.length, `${totalArticles > 0 ? Math.round((notifyItems.length / totalArticles) * 100) : 0}%`, notifyItems.reduce((s, i) => s + (i.views || 0), 0), notifyItems.length > 0 ? Math.round(notifyItems.reduce((s, i) => s + (i.views || 0), 0) / notifyItems.length) : 0, "Tương tác sinh viên cao"],
    [3, "Nghiên cứu Khoa học & ĐMST", researchItems.length, `${totalArticles > 0 ? Math.round((researchItems.length / totalArticles) * 100) : 0}%`, researchItems.reduce((s, i) => s + (i.views || 0), 0), researchItems.length > 0 ? Math.round(researchItems.reduce((s, i) => s + (i.views || 0), 0) / researchItems.length) : 0, "Uy tín học thuật"],
    [4, "Hợp tác Doanh nghiệp & Đối ngoại", coopItems.length, `${totalArticles > 0 ? Math.round((coopItems.length / totalArticles) * 100) : 0}%`, coopItems.reduce((s, i) => s + (i.views || 0), 0), coopItems.length > 0 ? Math.round(coopItems.reduce((s, i) => s + (i.views || 0), 0) / coopItems.length) : 0, "Lan tỏa giá trị thực tiễn"],
  ];

  channelsData.forEach((row, i) => {
    const r = ws1.getRow(chStart + 2 + i);
    r.values = row;
    r.height = 22;
    r.eachCell((cell, col) => {
      cell.border = BORDER_THIN;
      cell.font = { name: "Arial", size: 10 };
      if (col === 1 || col === 4) cell.alignment = { horizontal: "center", vertical: "middle" };
      else if (col === 3 || col === 5 || col === 6) {
        cell.alignment = { horizontal: "right", vertical: "middle" };
        if (typeof cell.value === "number") cell.numFmt = "#,##0";
      } else cell.alignment = { horizontal: "left", vertical: "middle" };
    });
  });

  // Table III: Top 5 Viral Articles
  const topStart = chStart + 7;
  ws1.mergeCells(`A${topStart}:G${topStart}`);
  const sec3 = ws1.getCell(`A${topStart}`);
  sec3.value = "III. TOP 5 BÀI VIẾT CÓ SỨC LAN TỎA MẠNH NHẤT KỲ";
  sec3.font = { name: "Arial", size: 11, bold: true, color: { argb: "FF1E3A8A" } };
  ws1.getRow(topStart).height = 24;

  const topHeaderRow = ws1.getRow(topStart + 1);
  topHeaderRow.values = ["Top", "Tiêu đề bài viết", "Ngày đăng", "Phân loại", "Lượt xem", "Trụ cột", "Liên kết"];
  topHeaderRow.height = 24;
  topHeaderRow.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    c.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
    c.border = BORDER_THIN;
  });

  top10Articles.slice(0, 5).forEach((item, i) => {
    const r = ws1.getRow(topStart + 2 + i);
    r.values = [
      `#${i + 1}`,
      item.title,
      item.display_date,
      item.type_label,
      item.views || 0,
      item.category || "Chung",
      item.link,
    ];
    r.height = 22;
    r.eachCell((cell, col) => {
      cell.border = BORDER_THIN;
      cell.font = { name: "Arial", size: 10 };
      if (col === 1 || col === 3 || col === 4) cell.alignment = { horizontal: "center", vertical: "middle" };
      else if (col === 5) {
        cell.alignment = { horizontal: "right", vertical: "middle" };
        cell.numFmt = "#,##0";
        cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF1E40AF" } };
      } else if (col === 7) {
        cell.alignment = { horizontal: "left", vertical: "middle" };
        cell.font = { name: "Arial", size: 9, color: { argb: "FF2563EB" }, underline: true };
      } else cell.alignment = { horizontal: "left", vertical: "middle" };
    });
  });

  // ──── SHEET 2: Danh sách Bài viết Chi tiết ────
  const ws2 = workbook.addWorksheet("Dữ liệu Tin bài", { views: [{ showGridLines: true }] });
  ws2.columns = [
    { key: "stt", width: 7 },
    { key: "date", width: 14 },
    { key: "type", width: 14 },
    { key: "title", width: 50 },
    { key: "views", width: 16 },
    { key: "category", width: 25 },
    { key: "scenario", width: 22 },
    { key: "link", width: 42 },
  ];
  ws2.mergeCells("A1:H1");
  const ws2A1 = ws2.getCell("A1");
  ws2A1.value =
    month === 0
      ? `TOÀN BỘ TIN BÀI CỔNG THÔNG TIN IUH - NĂM ${year} (${items.length} BÀI)`
      : `TOÀN BỘ TIN BÀI CỔNG THÔNG TIN IUH - THÁNG ${month}/${year} (${items.length} BÀI)`;
  ws2A1.font = { name: "Arial", size: 12, bold: true, color: { argb: "FF1E3A8A" } };
  ws2A1.alignment = { horizontal: "center", vertical: "middle" };
  ws2.getRow(1).height = 24;

  const hRow2 = ws2.getRow(3);
  hRow2.values = ["STT", "Ngày đăng", "Phân loại", "Tiêu đề bài viết", "Lượt xem", "Trụ cột phát triển", "Kịch bản", "Liên kết"];
  hRow2.height = 24;
  hRow2.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    c.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
    c.border = BORDER_THIN;
  });

  items.forEach((item, idx) => {
    const row = ws2.getRow(4 + idx);
    row.values = [
      idx + 1,
      item.display_date,
      item.type_label,
      item.title,
      item.views || 0,
      item.category || "Chung",
      item.scenario_name || "",
      item.link,
    ];
    row.height = 21;
    row.eachCell((cell, col) => {
      cell.border = BORDER_THIN;
      cell.font = { name: "Arial", size: 10 };
      if (col === 1 || col === 2 || col === 3) cell.alignment = { horizontal: "center", vertical: "middle" };
      else if (col === 5) {
        cell.alignment = { horizontal: "right", vertical: "middle" };
        cell.numFmt = "#,##0";
      } else if (col === 8) {
        cell.font = { name: "Arial", size: 9, color: { argb: "FF2563EB" }, underline: true };
      }
    });
  });

  // ──── SHEET 3: Phân tích 10 Trụ cột Chiến lược ────
  const ws3 = workbook.addWorksheet("10 Trụ cột Chiến lược", { views: [{ showGridLines: true }] });
  ws3.columns = [
    { width: 7 },
    { width: 38 },
    { width: 14 },
    { width: 14 },
    { width: 18 },
    { width: 18 },
    { width: 24 },
  ];
  ws3.mergeCells("A1:G1");
  const ws3A1 = ws3.getCell("A1");
  ws3A1.value =
    month === 0
      ? `PHÂN BỔ TRUYỀN THÔNG THEO 10 TRỤ CỘT CHIẾN LƯỢC IUH - NĂM ${year}`
      : `PHÂN BỔ TRUYỀN THÔNG THEO 10 TRỤ CỘT CHIẾN LƯỢC IUH - THÁNG ${month}/${year}`;
  ws3A1.font = { name: "Arial", size: 12, bold: true, color: { argb: "FF1E3A8A" } };
  ws3A1.alignment = { horizontal: "center", vertical: "middle" };
  ws3.getRow(1).height = 24;

  const hRow3 = ws3.getRow(3);
  hRow3.values = ["STT", "Trụ cột phát triển chiến lược", "Số bài", "Tỷ lệ (%)", "Tổng lượt xem", "TB / Bài", "Tình trạng truyền thông"];
  hRow3.height = 24;
  hRow3.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    c.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
    c.border = BORDER_THIN;
  });

  sortedPillars.forEach((p, idx) => {
    const row = ws3.getRow(4 + idx);
    const status = p.views >= 30000 ? "Dẫn dắt thương hiệu" : p.count >= 5 ? "Độ phủ tốt" : p.count >= 1 ? "Đang duy trì" : "Cần bổ sung";
    row.values = [
      idx + 1,
      p.pillar,
      p.count,
      `${p.pctCount}%`,
      p.views,
      p.avgViews,
      status,
    ];
    row.height = 22;
    row.eachCell((cell, col) => {
      cell.border = BORDER_THIN;
      cell.font = { name: "Arial", size: 10 };
      if (col === 1 || col === 4 || col === 7) cell.alignment = { horizontal: "center", vertical: "middle" };
      else if (col === 3 || col === 5 || col === 6) {
        cell.alignment = { horizontal: "right", vertical: "middle" };
        if (typeof cell.value === "number") cell.numFmt = "#,##0";
      } else cell.alignment = { horizontal: "left", vertical: "middle" };
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const fileName =
    month === 0
      ? `Bao_cao_chuyen_sau_Website_IUH_Nam_${year}_Giam_doc_Truyen_thong.xlsx`
      : `Bao_cao_chuyen_sau_Website_IUH_Thang_${month}_${year}_Giam_doc_Truyen_thong.xlsx`;
  downloadBlob(buffer, fileName);
}

export interface YearlyComparisonSummaryInput {
  year: number;
  totalArticles: number;
  countNews: number;
  countNotify: number;
  countResearch: number;
  countCoop: number;
  totalViews: number;
  avgViews: number;
  topArticle: { title: string; views?: number; link?: string } | null;
  items: Array<NewsItemExcel & { year?: number }>;
  monthlyBreakdown: Array<{
    month: number;
    totalArticles: number;
    countNews: number;
    countNotify: number;
    countResearch: number;
    countCoop: number;
    totalViews: number;
    avgViews: number;
    topArticle: { title: string; views?: number; link?: string } | null;
  }>;
}

/**
 * 4. Export Two-Year (YoY) Performance Comparison Report (.xlsx)
 */
export async function exportYearlyComparisonExcel(
  yearAData: YearlyComparisonSummaryInput,
  yearBData: YearlyComparisonSummaryInput
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Trung tâm Thông tin và Truyền thông - ICC IUH";
  workbook.created = new Date();

  const calcPct = (a: number, b: number): string => {
    if (b === 0) return a > 0 ? "+100%" : "0%";
    const pct = Math.round(((a - b) / b) * 1000) / 10;
    return `${pct >= 0 ? "+" : ""}${pct}%`;
  };

  // ──── SHEET 1: Tổng hợp so sánh 2 Năm ────
  const ws1 = workbook.addWorksheet(`So sánh ${yearAData.year} vs ${yearBData.year}`, {
    views: [{ showGridLines: true }],
  });
  ws1.columns = [
    { width: 7 },
    { width: 34 },
    { width: 20 },
    { width: 20 },
    { width: 18 },
    { width: 18 },
  ];

  ws1.mergeCells("A1:F1");
  ws1.getCell("A1").value =
    "TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP. HỒ CHÍ MINH - TRUNG TÂM THÔNG TIN VÀ TRUYỀN THÔNG (ICC)";
  ws1.getCell("A1").font = { name: "Arial", size: 10, bold: true, color: { argb: "FF1E3A8A" } };
  ws1.getCell("A1").alignment = { horizontal: "center", vertical: "middle" };
  ws1.getRow(1).height = 22;

  ws1.mergeCells("A2:F2");
  ws1.getCell("A2").value = `BÁO CÁO SO SÁNH HIỆU SUẤT WEBSITE IUH: NĂM ${yearAData.year} SO VỚI NĂM ${yearBData.year}`;
  ws1.getCell("A2").font = { name: "Arial", size: 13, bold: true, color: { argb: "FF1E3A8A" } };
  ws1.getCell("A2").alignment = { horizontal: "center", vertical: "middle" };
  ws1.getRow(2).height = 28;

  ws1.mergeCells("A3:F3");
  ws1.getCell("A3").value = `Xuất ngày: ${new Date().toLocaleDateString("vi-VN")} | Nguồn dữ liệu: iuh.edu.vn`;
  ws1.getCell("A3").font = { name: "Arial", size: 10, italic: true, color: { argb: "FF64748B" } };
  ws1.getCell("A3").alignment = { horizontal: "center", vertical: "middle" };
  ws1.getRow(3).height = 18;

  const h1 = ws1.getRow(5);
  h1.values = [
    "STT",
    "Chỉ tiêu so sánh",
    `Năm ${yearAData.year}`,
    `Năm ${yearBData.year}`,
    "Chênh lệch (Δ)",
    "Tăng trưởng YoY (%)",
  ];
  h1.height = 25;
  h1.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = BORDER_THIN;
  });

  const summaryRows: Array<[number, string, number | string, number | string, number | string, string]> = [
    [
      1,
      "Tổng sản lượng bài viết xuất bản",
      yearAData.totalArticles,
      yearBData.totalArticles,
      yearAData.totalArticles - yearBData.totalArticles,
      calcPct(yearAData.totalArticles, yearBData.totalArticles),
    ],
    [
      2,
      "  └ Tin tức hoạt động",
      yearAData.countNews,
      yearBData.countNews,
      yearAData.countNews - yearBData.countNews,
      calcPct(yearAData.countNews, yearBData.countNews),
    ],
    [
      3,
      "  └ Thông báo đào tạo / học vụ",
      yearAData.countNotify,
      yearBData.countNotify,
      yearAData.countNotify - yearBData.countNotify,
      calcPct(yearAData.countNotify, yearBData.countNotify),
    ],
    [
      4,
      "  └ Nghiên cứu khoa học & ĐMST",
      yearAData.countResearch,
      yearBData.countResearch,
      yearAData.countResearch - yearBData.countResearch,
      calcPct(yearAData.countResearch, yearBData.countResearch),
    ],
    [
      5,
      "  └ Hợp tác doanh nghiệp & Quốc tế",
      yearAData.countCoop,
      yearBData.countCoop,
      yearAData.countCoop - yearBData.countCoop,
      calcPct(yearAData.countCoop, yearBData.countCoop),
    ],
    [
      6,
      "Tổng lượt xem toàn cổng tin",
      yearAData.totalViews,
      yearBData.totalViews,
      yearAData.totalViews - yearBData.totalViews,
      calcPct(yearAData.totalViews, yearBData.totalViews),
    ],
    [
      7,
      "Lượt xem trung bình / bài",
      yearAData.avgViews,
      yearBData.avgViews,
      yearAData.avgViews - yearBData.avgViews,
      calcPct(yearAData.avgViews, yearBData.avgViews),
    ],
    [
      8,
      "Bài viết nổi bật nhất năm",
      yearAData.topArticle
        ? `${yearAData.topArticle.title} (${(yearAData.topArticle.views || 0).toLocaleString("vi-VN")} lượt)`
        : "—",
      yearBData.topArticle
        ? `${yearBData.topArticle.title} (${(yearBData.topArticle.views || 0).toLocaleString("vi-VN")} lượt)`
        : "—",
      "—",
      "—",
    ],
  ];

  summaryRows.forEach((vals, idx) => {
    const row = ws1.getRow(6 + idx);
    row.values = vals;
    row.height = idx === 7 ? 38 : 22;
    const isHighlight = idx === 0 || idx === 5;
    row.eachCell((cell, col) => {
      cell.border = BORDER_THIN;
      cell.font = {
        name: "Arial",
        size: 10,
        bold: isHighlight || col === 6,
        color: {
          argb:
            col === 6 && typeof vals[5] === "string" && vals[5].startsWith("+")
              ? "FF15803D"
              : col === 6 && typeof vals[5] === "string" && vals[5].startsWith("-")
                ? "FFB91C1C"
                : "FF0F172A",
        },
      };
      if (isHighlight) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF6FF" } };
      }
      if (col === 1 || col === 6) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      } else if (col >= 3 && col <= 5 && typeof cell.value === "number") {
        cell.alignment = { horizontal: "right", vertical: "middle" };
        cell.numFmt = "#,##0";
      } else {
        cell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
      }
    });
  });

  // ──── SHEET 2: Đối chiếu 12 Tháng cùng kỳ (YoY) ────
  const ws2 = workbook.addWorksheet("Đối chiếu 12 Tháng YoY", {
    views: [{ showGridLines: true }],
  });
  ws2.columns = [
    { width: 14 },
    { width: 15 },
    { width: 18 },
    { width: 15 },
    { width: 18 },
    { width: 14 },
    { width: 16 },
    { width: 18 },
  ];

  ws2.mergeCells("A1:H1");
  ws2.getCell("A1").value = `ĐỐI CHIẾU TỪNG THÁNG (T1–T12): NĂM ${yearAData.year} SO VỚI NĂM ${yearBData.year}`;
  ws2.getCell("A1").font = { name: "Arial", size: 12, bold: true, color: { argb: "FF1E3A8A" } };
  ws2.getCell("A1").alignment = { horizontal: "center", vertical: "middle" };
  ws2.getRow(1).height = 24;

  const h2 = ws2.getRow(3);
  h2.values = [
    "Tháng",
    `Số bài (${yearBData.year})`,
    `Lượt xem (${yearBData.year})`,
    `Số bài (${yearAData.year})`,
    `Lượt xem (${yearAData.year})`,
    "Δ Số bài",
    "Δ Lượt xem",
    "Tăng trưởng Views YoY",
  ];
  h2.height = 26;
  h2.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = BORDER_THIN;
  });

  for (let m = 1; m <= 12; m += 1) {
    const aM = yearAData.monthlyBreakdown.find((x) => x.month === m);
    const bM = yearBData.monthlyBreakdown.find((x) => x.month === m);
    const aArt = aM?.totalArticles || 0;
    const bArt = bM?.totalArticles || 0;
    const aViews = aM?.totalViews || 0;
    const bViews = bM?.totalViews || 0;
    const pct = calcPct(aViews, bViews);

    const row = ws2.getRow(3 + m);
    row.values = [
      `Tháng ${String(m).padStart(2, "0")}`,
      bArt,
      bViews,
      aArt,
      aViews,
      aArt - bArt,
      aViews - bViews,
      pct,
    ];
    row.height = 22;
    row.eachCell((cell, col) => {
      cell.border = BORDER_THIN;
      cell.font = { name: "Arial", size: 10, color: { argb: "FF0F172A" } };
      if (col === 1) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.font = { name: "Arial", size: 10, bold: true };
      } else if (col === 8) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.font = {
          name: "Arial",
          size: 10,
          bold: true,
          color: { argb: pct.startsWith("+") ? "FF15803D" : pct.startsWith("-") ? "FFB91C1C" : "FF475569" },
        };
      } else {
        cell.alignment = { horizontal: "right", vertical: "middle" };
        cell.numFmt = "#,##0";
      }
    });
  }

  const totalMRow = ws2.getRow(16);
  totalMRow.values = [
    "CẢ NĂM",
    yearBData.totalArticles,
    yearBData.totalViews,
    yearAData.totalArticles,
    yearAData.totalViews,
    yearAData.totalArticles - yearBData.totalArticles,
    yearAData.totalViews - yearBData.totalViews,
    calcPct(yearAData.totalViews, yearBData.totalViews),
  ];
  totalMRow.height = 25;
  totalMRow.eachCell((cell, col) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF6FF" } };
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF1E3A8A" } };
    cell.border = {
      top: { style: "thin", color: { argb: "FF1E3A8A" } },
      bottom: { style: "double", color: { argb: "FF1E3A8A" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
    if (col === 1 || col === 8) cell.alignment = { horizontal: "center", vertical: "middle" };
    else {
      cell.alignment = { horizontal: "right", vertical: "middle" };
      cell.numFmt = "#,##0";
    }
  });

  // ──── SHEET 3: Dữ liệu tin bài cả 2 năm ────
  const ws3 = workbook.addWorksheet("Dữ liệu Tin bài 2 Năm", {
    views: [{ showGridLines: true }],
  });
  ws3.columns = [
    { width: 7 },
    { width: 10 },
    { width: 14 },
    { width: 14 },
    { width: 50 },
    { width: 15 },
    { width: 24 },
    { width: 22 },
    { width: 42 },
  ];

  ws3.mergeCells("A1:I1");
  ws3.getCell("A1").value = `DANH SÁCH TOÀN BỘ TIN BÀI NĂM ${yearAData.year} & NĂM ${yearBData.year}`;
  ws3.getCell("A1").font = { name: "Arial", size: 12, bold: true, color: { argb: "FF1E3A8A" } };
  ws3.getCell("A1").alignment = { horizontal: "center", vertical: "middle" };
  ws3.getRow(1).height = 24;

  const h3 = ws3.getRow(3);
  h3.values = [
    "STT",
    "Năm",
    "Ngày đăng",
    "Phân loại",
    "Tiêu đề bài viết",
    "Lượt xem",
    "Trụ cột phát triển",
    "Kịch bản",
    "Liên kết bài viết",
  ];
  h3.height = 24;
  h3.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = BORDER_THIN;
  });

  const combinedArticles = [
    ...yearAData.items.map((it) => ({ ...it, _year: yearAData.year })),
    ...yearBData.items.map((it) => ({ ...it, _year: yearBData.year })),
  ].sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  combinedArticles.forEach((item, idx) => {
    const row = ws3.getRow(4 + idx);
    row.values = [
      idx + 1,
      item._year,
      item.display_date,
      item.type_label,
      item.title,
      item.views || 0,
      item.category || "Chung",
      item.scenario_name || "",
      item.link,
    ];
    row.height = 21;
    row.eachCell((cell, col) => {
      cell.border = BORDER_THIN;
      cell.font = { name: "Arial", size: 10 };
      if (col <= 4) cell.alignment = { horizontal: "center", vertical: "middle" };
      else if (col === 6) {
        cell.alignment = { horizontal: "right", vertical: "middle" };
        cell.numFmt = "#,##0";
      } else if (col === 9) {
        cell.font = { name: "Arial", size: 9, color: { argb: "FF2563EB" }, underline: true };
      }
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  downloadBlob(
    buffer,
    `Bao_cao_so_sanh_Website_IUH_Nam_${yearAData.year}_vs_${yearBData.year}.xlsx`
  );
}
