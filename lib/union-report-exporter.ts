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
} from 'docx';
import ExcelJS from 'exceljs';

export interface UnionActivityItem {
  id: string;
  title: string;
  date: string;
  month?: number;
  category: 'sinh_hoat' | 'cham_lo' | 'phong_trao' | 'thi_dua';
  categoryLabel: string;
  notes?: string;
  cost?: number;
  status: 'done' | 'in_progress';
}

export interface UnionMember {
  id: string;
  name: string;
  gender: 'Nam' | 'Nữ';
  title: string;
  birthday: string; // DD/MM/YYYY
  paidFee: boolean; // Da dong cong doan phi thang
  phone?: string;
  email?: string;
  isPartyMember?: boolean;
}

export interface UnionReportDocxOptions {
  year: number;
  month: number;
  totalMembers: number;
  femaleMembers: number;
  docDate: string;
  signName: string;
  activities: UnionActivityItem[];
  nextMonthPlan: string[];
  notes?: string;
}

/**
 * Xây dựng chuỗi văn bản nạp vào Báo cáo tháng Mục I.5
 */
export function buildUnionReportString(activities: UnionActivityItem[]): string {
  if (!activities || activities.length === 0) return '';
  const lines = activities.map((act) => {
    const dateStr = act.date ? ` (${act.date})` : '';
    return `+ Công tác Công đoàn: ${act.title}${dateStr}`;
  });
  return lines.join('\n');
}

/**
 * Xuất Báo cáo hoạt động Tổ Công đoàn chuẩn thể thức văn bản hành chính (.docx)
 */
export async function exportUnionReportDocx(options: UnionReportDocxOptions): Promise<Blob> {
  const { year, month, totalMembers, femaleMembers, docDate, signName, activities, nextMonthPlan } = options;

  const isFullYear = month === 0;
  const monthStr = String(month).padStart(2, '0');
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = isFullYear || month === 12 ? year + 1 : year;
  const nextMonthStr = String(nextMonth).padStart(2, '0');
  const periodTitleLabel = isFullYear ? `NĂM ${year}` : `THÁNG ${monthStr}/${year}`;
  const nextPeriodTitleLabel = isFullYear ? `NĂM ${nextYear}` : `THÁNG ${nextMonthStr}/${nextYear}`;
  const periodLowerLabel = isFullYear ? `năm ${year}` : `tháng ${monthStr}/${year}`;
  const nextPeriodLowerLabel = isFullYear ? `năm ${nextYear}` : `tháng ${nextMonthStr}/${nextYear}`;

  // Nhóm các hoạt động theo phân hệ
  const chamLoList = activities.filter((a) => a.category === 'cham_lo');
  const sinhHoatList = activities.filter((a) => a.category === 'sinh_hoat');
  const phongTraoList = activities.filter((a) => a.category === 'phong_trao');
  const thiDuaList = activities.filter((a) => a.category === 'thi_dua');

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: 'Times New Roman',
            size: 26, // 13pt
            color: '000000',
          },
          paragraph: {
            spacing: { line: 276, after: 120 }, // 1.15 line spacing, 6pt after
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1134, // 20mm
              bottom: 1134,
              left: 1701, // 30mm
              right: 1134, // 20mm
            },
          },
        },
        children: [
          // ─── Header: 2 cột ───
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.NONE },
              bottom: { style: BorderStyle.NONE },
              left: { style: BorderStyle.NONE },
              right: { style: BorderStyle.NONE },
              insideHorizontal: { style: BorderStyle.NONE },
              insideVertical: { style: BorderStyle.NONE },
            },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 48, type: WidthType.PERCENTAGE },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { line: 240, after: 20 },
                        children: [
                          new TextRun({ text: 'CÔNG ĐOÀN ĐH CÔNG NGHIỆP TP.HCM', size: 22, color: '000000' }),
                        ],
                      }),
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { line: 240, after: 20 },
                        children: [
                          new TextRun({ text: 'CÔNG ĐOÀN BỘ PHẬN TT TT-TT', bold: true, size: 22, color: '000000' }),
                        ],
                      }),
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { line: 240, after: 60 },
                        children: [
                          new TextRun({ text: 'TỔ CÔNG ĐOÀN', bold: true, size: 22, color: '000000' }),
                        ],
                      }),
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { line: 240, after: 0 },
                        children: [
                          new TextRun({ text: `Số:    /BC-TCĐ`, size: 24, italics: true, color: '000000' }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 52, type: WidthType.PERCENTAGE },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { line: 240, after: 20 },
                        children: [
                          new TextRun({ text: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', bold: true, size: 22, color: '000000' }),
                        ],
                      }),
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { line: 240, after: 60 },
                        children: [
                          new TextRun({ text: 'Độc lập - Tự do - Hạnh phúc', bold: true, size: 24, color: '000000' }),
                        ],
                      }),
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { line: 240, after: 0 },
                        children: [
                          new TextRun({ text: docDate || `TP. Hồ Chí Minh, ngày ${isFullYear ? '31' : '28'} tháng ${isFullYear ? '12' : monthStr} năm ${year}`, italics: true, size: 24, color: '000000' }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),

          // ─── Tiêu đề Báo cáo ───
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 240, after: 60 },
            children: [
              new TextRun({
                text: `BÁO CÁO HOẠT ĐỘNG TỔ CÔNG ĐOÀN ${periodTitleLabel}`,
                bold: true,
                size: 28, // 14pt
                color: '000000',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 200 },
            children: [
              new TextRun({
                text: `VÀ KẾ HOẠCH CÔNG TÁC ${nextPeriodTitleLabel}`,
                bold: true,
                size: 28,
                color: '000000',
              }),
            ],
          }),

          // ─── Kính gửi ───
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 200 },
            children: [
              new TextRun({
                text: 'Kính gửi: Ban Chấp hành Công đoàn Trường Đại học Công nghiệp TP.HCM',
                italics: true,
                bold: true,
                size: 24,
                color: '000000',
              }),
            ],
          }),

          // ─── Phần I: Tình hình đoàn viên & Người lao động ───
          new Paragraph({
            spacing: { before: 140, after: 80 },
            children: [
              new TextRun({ text: 'I. TÌNH HÌNH ĐOÀN VIÊN VÀ NGƯỜI LAO ĐỘNG', bold: true, size: 26, color: '000000' }),
            ],
          }),
          new Paragraph({
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: `- Tổng số đoàn viên trong Tổ Công đoàn: ${totalMembers} người (trong đó Nữ: ${femaleMembers} đồng chí).`,
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: '- Tình hình tư tưởng, đời sống: Toàn thể cán bộ, đoàn viên trong Tổ Công đoàn luôn an tâm công tác, tin tưởng vào sự lãnh đạo của Đảng ủy, Ban Giám hiệu Nhà trường và Ban Giám đốc Trung tâm; chấp hành nghiêm túc quy chế làm việc và nội quy cơ quan.',
              }),
            ],
          }),

          // ─── Phần II: Kết quả hoạt động trong kỳ ───
          new Paragraph({
            spacing: { before: 140, after: 80 },
            children: [
              new TextRun({ text: `II. KẾT QUẢ HOẠT ĐỘNG CÔNG ĐOÀN ${periodTitleLabel}`, bold: true, size: 26, color: '000000' }),
            ],
          }),

          // Mục 1: Đại diện bảo vệ quyền lợi & Chăm lo
          new Paragraph({
            spacing: { after: 60 },
            children: [
              new TextRun({ text: '1. Công tác chăm lo đời sống, bảo vệ quyền, lợi ích hợp pháp của đoàn viên:', bold: true }),
            ],
          }),
          ...(chamLoList.length > 0
            ? chamLoList.map(
                (act) =>
                  new Paragraph({
                    indent: { left: 360 },
                    spacing: { after: 40 },
                    children: [new TextRun({ text: `+ ${act.title}${act.date ? ` (${act.date})` : ''}` })],
                  })
              )
            : [
                new Paragraph({
                  indent: { left: 360 },
                  spacing: { after: 40 },
                  children: [new TextRun({ text: '+ Duy trì tốt công tác thăm hỏi ốm đau, hiếu hỷ và chúc mừng sinh nhật đoàn viên theo quy chế chi tiêu nội bộ.' })],
                }),
              ]),

          // Mục 2: Công tác sinh hoạt & Thu nộp công đoàn phí
          new Paragraph({
            spacing: { before: 80, after: 60 },
            children: [
              new TextRun({ text: '2. Công tác tổ chức sinh hoạt và thu nộp công đoàn phí:', bold: true }),
            ],
          }),
          ...(sinhHoatList.length > 0
            ? sinhHoatList.map(
                (act) =>
                  new Paragraph({
                    indent: { left: 360 },
                    spacing: { after: 40 },
                    children: [new TextRun({ text: `+ ${act.title}${act.date ? ` (${act.date})` : ''}` })],
                  })
              )
            : [
                new Paragraph({
                  indent: { left: 360 },
                  spacing: { after: 40 },
                  children: [new TextRun({ text: '+ Tổ chức sinh hoạt Tổ Công đoàn định kỳ đúng quy định; 100% đoàn viên tham gia đầy đủ.' })],
                }),
              ]),
          new Paragraph({
            indent: { left: 360 },
            spacing: { after: 40 },
            children: [new TextRun({ text: `+ Hoàn thành thu nộp công đoàn phí ${periodLowerLabel} của ${totalMembers}/${totalMembers} đoàn viên về Công đoàn Trường đúng thời hạn.` })],
          }),

          // Mục 3: Phong trào thi đua & Thiện nguyện
          new Paragraph({
            spacing: { before: 80, after: 60 },
            children: [
              new TextRun({ text: '3. Các phong trào thi đua, hoạt động văn hóa thể thao và xã hội từ thiện:', bold: true }),
            ],
          }),
          ...(phongTraoList.length > 0
            ? phongTraoList.map(
                (act) =>
                  new Paragraph({
                    indent: { left: 360 },
                    spacing: { after: 40 },
                    children: [new TextRun({ text: `+ ${act.title}${act.date ? ` (${act.date})` : ''}` })],
                  })
              )
            : [
                new Paragraph({
                  indent: { left: 360 },
                  spacing: { after: 40 },
                  children: [new TextRun({ text: '+ Tích cực tham gia các phong trào thi đua do Công đoàn cấp trên phát động.' })],
                }),
              ]),

          // Mục 4: Bồi dưỡng đoàn viên ưu tú & Thi đua
          new Paragraph({
            spacing: { before: 80, after: 60 },
            children: [
              new TextRun({ text: '4. Công tác phát triển đoàn viên và bồi dưỡng đoàn viên ưu tú cho Đảng:', bold: true }),
            ],
          }),
          ...(thiDuaList.length > 0
            ? thiDuaList.map(
                (act) =>
                  new Paragraph({
                    indent: { left: 360 },
                    spacing: { after: 40 },
                    children: [new TextRun({ text: `+ ${act.title}${act.date ? ` (${act.date})` : ''}` })],
                  })
              )
            : [
                new Paragraph({
                  indent: { left: 360 },
                  spacing: { after: 40 },
                  children: [new TextRun({ text: '+ Theo dõi, bồi dưỡng đoàn viên ưu tú để giới thiệu cho Chi bộ xem xét kết nạp Đảng.' })],
                }),
              ]),

          // ─── Phần III: Kế hoạch kỳ tới ───
          new Paragraph({
            spacing: { before: 140, after: 80 },
            children: [
              new TextRun({ text: `III. KẾ HOẠCH HOẠT ĐỘNG CÔNG ĐOÀN ${nextPeriodTitleLabel}`, bold: true, size: 26, color: '000000' }),
            ],
          }),
          ...(nextMonthPlan && nextMonthPlan.length > 0
            ? nextMonthPlan.map(
                (plan) =>
                  new Paragraph({
                    indent: { left: 360 },
                    spacing: { after: 40 },
                    children: [new TextRun({ text: `+ ${plan}` })],
                  })
              )
            : [
                new Paragraph({
                  indent: { left: 360 },
                  spacing: { after: 40 },
                  children: [new TextRun({ text: `+ Duy trì sinh hoạt Tổ Công đoàn định kỳ ${nextPeriodLowerLabel}.` })],
                }),
                new Paragraph({
                  indent: { left: 360 },
                  spacing: { after: 40 },
                  children: [new TextRun({ text: `+ Thu nộp công đoàn phí ${nextPeriodLowerLabel}.` })],
                }),
                new Paragraph({
                  indent: { left: 360 },
                  spacing: { after: 40 },
                  children: [new TextRun({ text: '+ Kịp thời thăm hỏi ốm đau, hiếu hỷ và chăm lo quyền lợi chính đáng cho người lao động.' })],
                }),
              ]),

          // ─── Chữ ký ───
          new Paragraph({ spacing: { before: 240, after: 40 } }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.NONE },
              bottom: { style: BorderStyle.NONE },
              left: { style: BorderStyle.NONE },
              right: { style: BorderStyle.NONE },
              insideHorizontal: { style: BorderStyle.NONE },
              insideVertical: { style: BorderStyle.NONE },
            },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.LEFT,
                        spacing: { line: 240, after: 20 },
                        children: [new TextRun({ text: 'Nơi nhận:', bold: true, italics: true, size: 22 })],
                      }),
                      new Paragraph({
                        alignment: AlignmentType.LEFT,
                        spacing: { line: 240, after: 20 },
                        children: [new TextRun({ text: '- Ban Giám đốc TT TT-TT (để b/c);', size: 20 })],
                      }),
                      new Paragraph({
                        alignment: AlignmentType.LEFT,
                        spacing: { line: 240, after: 20 },
                        children: [new TextRun({ text: '- CĐBP TT TT-TT;', size: 20 })],
                      }),
                      new Paragraph({
                        alignment: AlignmentType.LEFT,
                        spacing: { line: 240, after: 20 },
                        children: [new TextRun({ text: '- Lưu Tổ Công đoàn.', size: 20 })],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { line: 240, after: 20 },
                        children: [
                          new TextRun({ text: 'TM. TỔ CÔNG ĐOÀN', bold: true, size: 24 }),
                        ],
                      }),
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { line: 240, after: 400 },
                        children: [
                          new TextRun({ text: 'TỔ TRƯỞNG', bold: true, size: 24 }),
                        ],
                      }),
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { line: 240, after: 20 },
                        children: [
                          new TextRun({ text: signName || 'Nguyễn Văn A', bold: true, size: 24 }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      },
    ],
  });

  return await Packer.toBlob(doc);
}

/**
 * Xuất bảng tính Excel (.xlsx) Thống kê Hoạt động & Kinh phí Tổ Công đoàn (theo tháng hoặc cả năm)
 */
export async function exportUnionReportExcel(options: {
  year: number;
  month: number; // 0 = cả năm
  totalMembers: number;
  femaleMembers: number;
  activities: UnionActivityItem[];
}): Promise<Blob> {
  const { year, month, totalMembers, femaleMembers, activities } = options;
  const isFullYear = month === 0;
  const mStr = String(month).padStart(2, '0');
  const periodUpper = isFullYear ? `NĂM ${year}` : `THÁNG ${mStr}/${year}`;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Tổ Công đoàn ICC - IUH';
  wb.created = new Date();

  const borderThin: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  // Sheet 1: Tổng hợp theo Nhóm & Tháng
  const ws1 = wb.addWorksheet('Tổng hợp Công đoàn', { views: [{ showGridLines: true }] });
  ws1.columns = [
    { width: 8 },
    { width: 34 },
    { width: 16 },
    { width: 20 },
    { width: 28 },
  ];

  ws1.mergeCells('A1:E1');
  ws1.getCell('A1').value = 'CÔNG ĐOÀN ĐẠI HỌC CÔNG NGHIỆP TP.HCM - TỔ CÔNG ĐOÀN ICC';
  ws1.getCell('A1').font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };
  ws1.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  ws1.getRow(1).height = 22;

  ws1.mergeCells('A2:E2');
  ws1.getCell('A2').value = `BÁO CÁO TỔNG HỢP HOẠT ĐỘNG CÔNG ĐOÀN ${periodUpper}`;
  ws1.getCell('A2').font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FF1E3A8A' } };
  ws1.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
  ws1.getRow(2).height = 26;

  ws1.mergeCells('A3:E3');
  ws1.getCell('A3').value = `Tổng đoàn viên: ${totalMembers} (Nữ: ${femaleMembers}) | Xuất ngày: ${new Date().toLocaleDateString('vi-VN')}`;
  ws1.getCell('A3').font = { name: 'Arial', size: 10, italic: true, color: { argb: 'FF64748B' } };
  ws1.getCell('A3').alignment = { horizontal: 'center', vertical: 'middle' };
  ws1.getRow(3).height = 18;

  const h1 = ws1.getRow(5);
  h1.values = ['STT', 'Nhóm hoạt động', 'Số hoạt động', 'Tổng kinh phí (đ)', 'Ghi chú'];
  h1.height = 24;
  h1.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = borderThin;
  });

  const groups: Array<{ key: UnionActivityItem['category']; label: string }> = [
    { key: 'cham_lo', label: 'Chăm lo đời sống & bảo vệ quyền lợi' },
    { key: 'sinh_hoat', label: 'Sinh hoạt Tổ Công đoàn & Đoàn phí' },
    { key: 'phong_trao', label: 'Phong trào văn hóa, thể thao & xã hội' },
    { key: 'thi_dua', label: 'Thi đua & Bồi dưỡng đoàn viên ưu tú' },
  ];

  groups.forEach((g, idx) => {
    const matched = activities.filter((a) => a.category === g.key);
    const sumCost = matched.reduce((s, a) => s + Number(a.cost || 0), 0);
    const row = ws1.getRow(6 + idx);
    row.values = [idx + 1, g.label, matched.length, sumCost, ''];
    row.height = 22;
    row.eachCell((cell, col) => {
      cell.border = borderThin;
      cell.font = { name: 'Arial', size: 10 };
      if (col === 1) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else if (col === 3 || col === 4) {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        cell.numFmt = '#,##0';
      } else cell.alignment = { horizontal: 'left', vertical: 'middle' };
    });
  });

  const totalCost = activities.reduce((s, a) => s + Number(a.cost || 0), 0);
  const totRow = ws1.getRow(10);
  totRow.values = ['', 'TỔNG CỘNG', activities.length, totalCost, ''];
  totRow.height = 24;
  totRow.eachCell((cell, col) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };
    cell.border = borderThin;
    if (col === 3 || col === 4) {
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.numFmt = '#,##0';
    }
  });

  if (isFullYear) {
    ws1.getCell('A12').value = 'PHÂN BỔ HOẠT ĐỘNG THEO 12 THÁNG TRONG NĂM';
    ws1.getCell('A12').font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF1E3A8A' } };
    const mh = ws1.getRow(13);
    mh.values = ['Tháng', 'Kỳ báo cáo', 'Số hoạt động', 'Tổng kinh phí (đ)', 'Hoạt động tiêu biểu'];
    mh.height = 23;
    mh.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = borderThin;
    });
    for (let m = 1; m <= 12; m += 1) {
      const mActs = activities.filter((a) => {
        if (a.month === m) return true;
        const p = (a.date || '').split('/');
        return p.length >= 2 && Number(p[1]) === m;
      });
      const mCost = mActs.reduce((s, a) => s + Number(a.cost || 0), 0);
      const mr = ws1.getRow(13 + m);
      mr.values = [m, `Tháng ${String(m).padStart(2, '0')}/${year}`, mActs.length, mCost, mActs[0]?.title || '—'];
      mr.height = 21;
      mr.eachCell((cell, col) => {
        cell.border = borderThin;
        cell.font = { name: 'Arial', size: 10 };
        if (col === 1) cell.alignment = { horizontal: 'center', vertical: 'middle' };
        else if (col === 3 || col === 4) {
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
          cell.numFmt = '#,##0';
        }
      });
    }
  }

  // Sheet 2: Danh sách hoạt động chi tiết
  const ws2 = wb.addWorksheet('Danh sách Hoạt động', { views: [{ showGridLines: true }] });
  ws2.columns = [
    { width: 7 },
    { width: 14 },
    { width: 22 },
    { width: 46 },
    { width: 16 },
    { width: 32 },
  ];
  ws2.mergeCells('A1:F1');
  ws2.getCell('A1').value = `CHI TIẾT HOẠT ĐỘNG TỔ CÔNG ĐOÀN ICC - ${periodUpper}`;
  ws2.getCell('A1').font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF1E3A8A' } };
  ws2.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  ws2.getRow(1).height = 24;

  const h2 = ws2.getRow(3);
  h2.values = ['STT', 'Ngày diễn ra', 'Phân loại', 'Nội dung hoạt động', 'Kinh phí (đ)', 'Ghi chú'];
  h2.height = 24;
  h2.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = borderThin;
  });

  activities.forEach((act, idx) => {
    const r = ws2.getRow(4 + idx);
    r.values = [
      idx + 1,
      act.date || 'Trong kỳ',
      act.categoryLabel,
      act.title,
      Number(act.cost || 0),
      act.notes || '',
    ];
    r.height = 22;
    r.eachCell((cell, col) => {
      cell.border = borderThin;
      cell.font = { name: 'Arial', size: 10 };
      if (col === 1 || col === 2) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else if (col === 5) {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        cell.numFmt = '#,##0';
      } else cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
