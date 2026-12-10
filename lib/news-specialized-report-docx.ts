import {
  Document,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  BorderStyle,
  Packer,
  ShadingType,
} from "docx";
import { IUHNewsItem } from "@/app/admin/report/_components/NewsWebsiteReport";

export interface SpecializedDirectorReportData {
  month: number;
  year: number;
  directorName?: string;
  reporterName?: string;
  items: IUHNewsItem[];
  prevMonthItems?: IUHNewsItem[];
}

/**
 * Helper to download Blob
 */
function downloadDocxBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const TABLE_BORDER_THIN = {
  top: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  left: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  right: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: "E2E8F0" },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: "E2E8F0" },
};

const NO_BORDER = {
  top: { style: BorderStyle.NONE },
  bottom: { style: BorderStyle.NONE },
  left: { style: BorderStyle.NONE },
  right: { style: BorderStyle.NONE },
  insideHorizontal: { style: BorderStyle.NONE },
  insideVertical: { style: BorderStyle.NONE },
};

/**
 * Generate Executive Director Specialized Report (.docx)
 */
export async function exportDirectorSpecializedReportDocx(data: SpecializedDirectorReportData) {
  const { month, year, directorName = "Phan Minh Trí", reporterName = "Hà Hữu Tài", items, prevMonthItems = [] } = data;

  // 1. Calculations
  const totalArticles = items.length;
  const totalViews = items.reduce((sum, it) => sum + (it.views || 0), 0);
  const avgViews = totalArticles > 0 ? Math.round(totalViews / totalArticles) : 0;

  const prevTotalViews = prevMonthItems.reduce((sum, it) => sum + (it.views || 0), 0);
  const prevTotalArticles = prevMonthItems.length;
  const viewsGrowth = prevTotalViews > 0 ? Math.round(((totalViews - prevTotalViews) / prevTotalViews) * 1000) / 10 : null;

  // 4 Channel groups
  const newsItems = items.filter((i) => i.type === "tin_tuc");
  const notifyItems = items.filter((i) => i.type === "thong_bao");
  const researchItems = items.filter((i) => i.type === "nghien_cuu");
  const coopItems = items.filter((i) => i.type === "hop_tac");

  const newsViews = newsItems.reduce((s, i) => s + (i.views || 0), 0);
  const notifyViews = notifyItems.reduce((s, i) => s + (i.views || 0), 0);
  const researchViews = researchItems.reduce((s, i) => s + (i.views || 0), 0);
  const coopViews = coopItems.reduce((s, i) => s + (i.views || 0), 0);

  // 10 Pillars breakdown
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

  // Top Viral Articles
  const sortedByViews = [...items].sort((a, b) => (b.views || 0) - (a.views || 0));
  const top10Articles = sortedByViews.slice(0, 10);
  const viralCount = items.filter((i) => (i.views || 0) >= 3000).length;
  const viralPct = totalArticles > 0 ? Math.round((viralCount / totalArticles) * 100) : 0;

  // Header Table (Decree 30/2020/ND-CP)
  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDER,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 48, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP.HCM",
                    font: "Times New Roman",
                    size: 20,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "TRUNG TÂM THÔNG TIN VÀ TRUYỀN THÔNG",
                    font: "Times New Roman",
                    bold: true,
                    size: 20,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "Số:       /BC-TTTT-ĐHTT",
                    font: "Times New Roman",
                    italics: true,
                    size: 20,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 52, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
                    font: "Times New Roman",
                    bold: true,
                    size: 20,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "Độc lập - Tự do - Hạnh phúc",
                    font: "Times New Roman",
                    bold: true,
                    size: 21,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text:
                      month === 0
                        ? `TP. Hồ Chí Minh, ngày 31 tháng 12 năm ${year}`
                        : `TP. Hồ Chí Minh, ngày 30 tháng ${String(month).padStart(2, "0")} năm ${year}`,
                    font: "Times New Roman",
                    italics: true,
                    size: 20,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // Table 1: Macro KPIs
  const kpiTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDER_THIN,
    rows: [
      new TableRow({
        children: [
          makeHeaderCell("Chỉ số Truyền thông Trọng yếu", 45),
          makeHeaderCell(month === 0 ? `Kết quả Năm ${year}` : `Kết quả Tháng ${month}/${year}`, 25),
          makeHeaderCell("Đánh giá Chiến lược", 30),
        ],
      }),
      makeKpiRow("Tổng sản lượng bài viết xuất bản", `${totalArticles} bài`, "Ổn định dòng tin đa kênh"),
      makeKpiRow("Tổng lượt xem toàn cổng thông tin", `${totalViews.toLocaleString("vi-VN")} lượt`, viewsGrowth !== null ? `Tăng trưởng ${viewsGrowth >= 0 ? "+" : ""}${viewsGrowth}% MoM` : "Kỳ đối chiếu cơ sở"),
      makeKpiRow("Hiệu suất tiếp cận trung bình", `${avgViews.toLocaleString("vi-VN")} lượt/bài`, avgViews >= 5000 ? "Sức hút vượt trội (> 5k/bài)" : "Độ lan tỏa tích cực"),
      makeKpiRow("Tỷ lệ bài viết lan tỏa cao (> 3.000 lượt)", `${viralCount} bài (${viralPct}%)`, "Tác động thương hiệu sâu rộng"),
      makeKpiRow("Trụ cột phát triển thu hút độc giả nhất", sortedPillars[0]?.pillar || "Chung", `${sortedPillars[0]?.views.toLocaleString("vi-VN") || 0} lượt xem`),
    ],
  });

  // Table 2: 4 Channels Breakdown
  const channelTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDER_THIN,
    rows: [
      new TableRow({
        children: [
          makeHeaderCell("STT", 8),
          makeHeaderCell("Kênh truyền thông", 32),
          makeHeaderCell("Số bài", 12),
          makeHeaderCell("Tỷ trọng", 14),
          makeHeaderCell("Tổng lượt xem", 18),
          makeHeaderCell("TB/Bài", 16),
        ],
      }),
      makeChannelRow(1, "Tin tức Hoạt động Nhà trường", newsItems.length, totalArticles, newsViews),
      makeChannelRow(2, "Thông báo Chỉ đạo & Học vụ", notifyItems.length, totalArticles, notifyViews),
      makeChannelRow(3, "Nghiên cứu Khoa học & ĐMST", researchItems.length, totalArticles, researchViews),
      makeChannelRow(4, "Hợp tác Doanh nghiệp & Quốc tế", coopItems.length, totalArticles, coopViews),
      new TableRow({
        children: [
          makeCell("—", AlignmentType.CENTER, true, "EFF6FF"),
          makeCell("TỔNG CỘNG TOÀN KỲ", AlignmentType.LEFT, true, "EFF6FF"),
          makeCell(String(totalArticles), AlignmentType.CENTER, true, "EFF6FF"),
          makeCell("100%", AlignmentType.CENTER, true, "EFF6FF"),
          makeCell(totalViews.toLocaleString("vi-VN"), AlignmentType.RIGHT, true, "EFF6FF"),
          makeCell(avgViews.toLocaleString("vi-VN"), AlignmentType.RIGHT, true, "EFF6FF"),
        ],
      }),
    ],
  });

  // Table 3: Top 10 Pillars
  const pillarRows = sortedPillars.slice(0, 10).map((p, idx) => {
    return new TableRow({
      children: [
        makeCell(String(idx + 1), AlignmentType.CENTER, false),
        makeCell(p.pillar, AlignmentType.LEFT, true),
        makeCell(String(p.count), AlignmentType.CENTER, false),
        makeCell(`${p.pctCount}%`, AlignmentType.CENTER, false),
        makeCell(p.views.toLocaleString("vi-VN"), AlignmentType.RIGHT, false),
        makeCell(p.avgViews.toLocaleString("vi-VN"), AlignmentType.RIGHT, false),
      ],
    });
  });

  const pillarTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDER_THIN,
    rows: [
      new TableRow({
        children: [
          makeHeaderCell("STT", 8),
          makeHeaderCell("Trụ cột Phát triển Chiến lược", 40),
          makeHeaderCell("Số bài", 12),
          makeHeaderCell("Tỷ lệ", 12),
          makeHeaderCell("Tổng lượt xem", 16),
          makeHeaderCell("TB / Bài", 12),
        ],
      }),
      ...pillarRows,
    ],
  });

  // Table 4: Top 5 Viral Articles
  const topArticleRows = top10Articles.slice(0, 5).map((it, idx) => {
    return new TableRow({
      children: [
        makeCell(String(idx + 1), AlignmentType.CENTER, false),
        makeCell(it.title, AlignmentType.LEFT, true),
        makeCell(it.display_date, AlignmentType.CENTER, false),
        makeCell(it.type_label, AlignmentType.CENTER, false),
        makeCell((it.views || 0).toLocaleString("vi-VN"), AlignmentType.RIGHT, true),
      ],
    });
  });

  const topArticleTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDER_THIN,
    rows: [
      new TableRow({
        children: [
          makeHeaderCell("Top", 8),
          makeHeaderCell("Tiêu đề bài viết xuất sắc", 48),
          makeHeaderCell("Ngày đăng", 14),
          makeHeaderCell("Phân loại", 14),
          makeHeaderCell("Lượt xem", 16),
        ],
      }),
      ...topArticleRows,
    ],
  });

  // Signatures Table
  const signTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDER,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                children: [new TextRun({ text: "Nơi nhận:", font: "Times New Roman", bold: true, italics: true, size: 20 })],
              }),
              new Paragraph({
                children: [new TextRun({ text: "- Ban Giám hiệu (để báo cáo);", font: "Times New Roman", size: 18 })],
              }),
              new Paragraph({
                children: [new TextRun({ text: "- Ban Giám đốc Trung tâm ICC;", font: "Times New Roman", size: 18 })],
              }),
              new Paragraph({
                children: [new TextRun({ text: "- Các đơn vị thuộc Trường;", font: "Times New Roman", size: 18 })],
              }),
              new Paragraph({
                children: [new TextRun({ text: "- Lưu: VT, TTTT.", font: "Times New Roman", size: 18 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "GIÁM ĐỐC TRUYỀN THÔNG",
                    font: "Times New Roman",
                    bold: true,
                    size: 21,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "(Ký, ghi rõ họ tên)",
                    font: "Times New Roman",
                    italics: true,
                    size: 19,
                  }),
                ],
              }),
              new Paragraph({ text: "" }),
              new Paragraph({ text: "" }),
              new Paragraph({ text: "" }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: directorName,
                    font: "Times New Roman",
                    bold: true,
                    size: 22,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // Document Assembly
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1134, // ~2.0 cm
              bottom: 1134, // ~2.0 cm
              left: 1701, // ~3.0 cm
              right: 1134, // ~2.0 cm
            },
          },
        },
        children: [
          headerTable,
          new Paragraph({ text: "" }),

          // Report Title
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: "BÁO CÁO ĐẶC THÙ",
                font: "Times New Roman",
                bold: true,
                size: 28,
                color: "1E3A8A",
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: `ĐÁNH GIÁ HIỆU QUẢ TRUYỀN THÔNG CỔNG THÔNG TIN ĐIỆN TỬ IUH`,
                font: "Times New Roman",
                bold: true,
                size: 26,
                color: "1E3A8A",
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: month === 0 ? `CẢ NĂM ${year}` : `THÁNG ${month} NĂM ${year}`,
                font: "Times New Roman",
                bold: true,
                size: 24,
                color: "1E3A8A",
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: "(Báo cáo Chiến lược phân tích Đa chiều dành cho Giám đốc Truyền thông & Ban Giám hiệu)",
                font: "Times New Roman",
                italics: true,
                size: 20,
                color: "64748B",
              }),
            ],
          }),
          new Paragraph({ text: "" }),

          // SECTION I
          makeSectionHeading("I. TỔNG QUAN HIỆU SUẤT TRUYỀN THÔNG SỐ (MACRO KPIS)"),
          new Paragraph({
            alignment: AlignmentType.BOTH,
            children: [
              new TextRun({
                text:
                  month === 0
                    ? `Trong năm ${year}, Cổng thông tin điện tử Trường Đại học Công nghiệp TP. Hồ Chí Minh (iuh.edu.vn) ghi nhận tổng sản lượng xuất bản `
                    : `Trong tháng ${month}/${year}, Cổng thông tin điện tử Trường Đại học Công nghiệp TP. Hồ Chí Minh (iuh.edu.vn) ghi nhận tổng sản lượng xuất bản `,
                font: "Times New Roman",
                size: 22,
              }),
              new TextRun({
                text: `${totalArticles} bài viết`,
                font: "Times New Roman",
                bold: true,
                size: 22,
              }),
              new TextRun({
                text: `, thu hút tổng cộng `,
                font: "Times New Roman",
                size: 22,
              }),
              new TextRun({
                text: `${totalViews.toLocaleString("vi-VN")} lượt xem`,
                font: "Times New Roman",
                bold: true,
                size: 22,
              }),
              new TextRun({
                text: ` từ độc giả, cán bộ giảng viên, sinh viên, doanh nghiệp đối tác và cộng đồng xã hội. Hiệu suất tiếp cận bình quân đạt `,
                font: "Times New Roman",
                size: 22,
              }),
              new TextRun({
                text: `${avgViews.toLocaleString("vi-VN")} lượt xem / bài`,
                font: "Times New Roman",
                bold: true,
                size: 22,
              }),
              new TextRun({
                text: viewsGrowth !== null ? `, tăng trưởng ${viewsGrowth >= 0 ? "+" : ""}${viewsGrowth}% so với kỳ tháng trước.` : `.`,
                font: "Times New Roman",
                size: 22,
              }),
            ],
          }),
          new Paragraph({ text: "" }),
          kpiTable,
          new Paragraph({ text: "" }),

          // SECTION II
          makeSectionHeading("II. CƠ CẤU PHÂN BỔ THEO 4 NHÓM KÊNH TRUYỀN THÔNG"),
          new Paragraph({
            alignment: AlignmentType.BOTH,
            children: [
              new TextRun({
                text: `Dòng chảy thông tin trên Website IUH được cấu trúc chặt chẽ qua 4 kênh chính: Tin tức tổng hợp, Thông báo học vụ/chỉ đạo, Nghiên cứu khoa học & Đổi mới sáng tạo, và Hợp tác Doanh nghiệp/Đối ngoại. Cơ cấu chi tiết như sau:`,
                font: "Times New Roman",
                size: 22,
              }),
            ],
          }),
          new Paragraph({ text: "" }),
          channelTable,
          new Paragraph({ text: "" }),

          // SECTION III
          makeSectionHeading("III. ĐỐI CHIẾU MỨC ĐỘ PHỦ TRUYỀN THÔNG THEO 10 TRỤ CỘT CHIẾN LƯỢC"),
          new Paragraph({
            alignment: AlignmentType.BOTH,
            children: [
              new TextRun({
                text: `Các bài viết được gắn kết chặt chẽ với Chiến lược Phát triển Nhà trường giai đoạn 2021–2026 và Tầm nhìn 2030 thông qua 10 Trụ cột hành động. Phân bổ số lượng và lượt tương tác cụ thể:`,
                font: "Times New Roman",
                size: 22,
              }),
            ],
          }),
          new Paragraph({ text: "" }),
          pillarTable,
          new Paragraph({ text: "" }),

          // SECTION IV
          makeSectionHeading("IV. BẢNG XẾP HẠNG BÀI VIẾT LAN TỎA CAO & MA TRẬN TÁC ĐỘNG"),
          new Paragraph({
            alignment: AlignmentType.BOTH,
            children: [
              new TextRun({
                text: `Trong kỳ ghi nhận ${viralCount} bài viết đạt trên 3.000 lượt xem (chiếm ${viralPct}% tổng sản lượng). Dưới đây là danh sách 5 bài viết có sức lan tỏa mạnh mẽ nhất:`,
                font: "Times New Roman",
                size: 22,
              }),
            ],
          }),
          new Paragraph({ text: "" }),
          topArticleTable,
          new Paragraph({ text: "" }),

          // SECTION V
          makeSectionHeading("V. ĐÁNH GIÁ ĐIỂM SÁNG & ĐIỂM NGHẼN TRUYỀN THÔNG CỦA GIÁM ĐỐC"),
          makeBullet("1. Điểm sáng nổi bật:", true),
          makeBullet(`- Dòng tin Hợp tác Doanh nghiệp và Nghiên cứu khoa học thu hút sự quan tâm lớn, khẳng định uy tín học thuật và tính ứng dụng của IUH.`),
          makeBullet(`- Tốc độ đưa tin sự kiện trọng thể đạt dưới 24h kể từ khi bế mạc sự kiện, hình ảnh chuẩn nét, thông điệp rõ ràng.`),
          makeBullet(`- Các bài thông báo liên quan đến quyền lợi sinh viên và bảo hiểm đạt lưu lượng tra cứu ổn định trên 3.000 lượt xem.`),
          new Paragraph({ text: "" }),
          makeBullet("2. Điểm nghẽn & Tồn tại cần tháo gỡ:", true),
          makeBullet(`- Mảng Chuyển đổi số & Cơ sở vật chất mới có tỷ trọng bài viết còn thấp (${sortedPillars.find(p => p.pillar.includes("CSVC"))?.count || 0} bài), chưa phản ánh hết các bước tiến về hạ tầng thông minh của Trường.`),
          makeBullet(`- Lịch phát hành tin tức còn dồn vào giữa và cuối tuần, các ngày đầu tuần lưu lượng tin cập nhật còn thưa thớt.`),
          new Paragraph({ text: "" }),

          // SECTION VI
          makeSectionHeading("VI. ĐỊNH HƯỚNG CHIẾN LƯỢC & CHỈ ĐẠO CỦA GIÁM ĐỐC TRUYỀN THÔNG THÁNG TỚI"),
          makeBullet(`1. Chủ động phát hiện đề tài: Đẩy mạnh tuyến bài chuyên sâu về Nhà khoa học IUH, các công bố quốc tế chuẩn Q1/Scopus và sáng kiến sinh viên khởi nghiệp.`),
          makeBullet(`2. Tối ưu hóa SEO & Đa phương tiện: 100% bài viết mới phải có từ khóa chuẩn SEO Cổng thông tin, tối thiểu 2 ảnh báo chí chất lượng cao và dẫn nguồn tài liệu tham khảo chính thống.`),
          makeBullet(`3. Phối hợp liên đơn vị: Thiết lập kênh kết nối tác nghiệp nhanh với 18 Khoa/Viện để tiếp nhận thông tin sự kiện hội thảo trước ít nhất 48 giờ.`),
          makeBullet(`4. Tăng cường phân phối đa kênh: Tích hợp mã QR trỏ về bài viết Web trên các ấn phẩm poster, bản tin nội bộ và kênh mạng xã hội chính thức của Trường.`),
          new Paragraph({ text: "" }),
          new Paragraph({ text: "" }),

          // SIGNATURES
          signTable,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const mStr = String(month).padStart(2, "0");
  const fileName =
    month === 0
      ? `Bao_cao_dac_thu_Website_IUH_Nam_${year}_Giam_doc_Truyen_thong.docx`
      : `Bao_cao_dac_thu_Website_IUH_Thang_${mStr}_${year}_Giam_doc_Truyen_thong.docx`;
  downloadDocxBlob(blob, fileName);
}

// ── Helpers ──
function makeSectionHeading(title: string) {
  return new Paragraph({
    spacing: { before: 240, after: 120 },
    children: [
      new TextRun({
        text: title,
        font: "Times New Roman",
        bold: true,
        size: 24,
        color: "1E3A8A",
      }),
    ],
  });
}

function makeBullet(text: string, isBold: boolean = false) {
  return new Paragraph({
    spacing: { before: 60, after: 60 },
    children: [
      new TextRun({
        text,
        font: "Times New Roman",
        bold: isBold,
        size: 22,
      }),
    ],
  });
}

function makeHeaderCell(text: string, widthPct: number) {
  return new TableCell({
    width: { size: widthPct, type: WidthType.PERCENTAGE },
    shading: { type: ShadingType.SOLID, color: "1E3A8A" },
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text,
            font: "Times New Roman",
            bold: true,
            color: "FFFFFF",
            size: 20,
          }),
        ],
      }),
    ],
  });
}

function makeCell(text: string, alignment: any = AlignmentType.LEFT, bold: boolean = false, bgColor?: string) {
  return new TableCell({
    shading: bgColor ? { type: ShadingType.SOLID, color: bgColor } : undefined,
    children: [
      new Paragraph({
        alignment,
        children: [
          new TextRun({
            text,
            font: "Times New Roman",
            bold,
            size: 20,
            color: "0F172A",
          }),
        ],
      }),
    ],
  });
}

function makeKpiRow(title: string, value: string, note: string) {
  return new TableRow({
    children: [
      makeCell(title, AlignmentType.LEFT, true),
      makeCell(value, AlignmentType.CENTER, true),
      makeCell(note, AlignmentType.LEFT, false),
    ],
  });
}

function makeChannelRow(stt: number, name: string, count: number, total: number, views: number) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  const avg = count > 0 ? Math.round(views / count) : 0;
  return new TableRow({
    children: [
      makeCell(String(stt), AlignmentType.CENTER, false),
      makeCell(name, AlignmentType.LEFT, true),
      makeCell(String(count), AlignmentType.CENTER, false),
      makeCell(`${pct}%`, AlignmentType.CENTER, false),
      makeCell(views.toLocaleString("vi-VN"), AlignmentType.RIGHT, false),
      makeCell(avg.toLocaleString("vi-VN"), AlignmentType.RIGHT, false),
    ],
  });
}
