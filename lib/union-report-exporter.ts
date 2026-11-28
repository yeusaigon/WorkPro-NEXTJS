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

export interface UnionActivityItem {
  id: string;
  title: string;
  date: string;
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

  const monthStr = String(month).padStart(2, '0');
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonthStr = String(nextMonth).padStart(2, '0');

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
                          new TextRun({ text: docDate || `TP. Hồ Chí Minh, ngày 28 tháng ${monthStr} năm ${year}`, italics: true, size: 24, color: '000000' }),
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
                text: `BÁO CÁO HOẠT ĐỘNG TỔ CÔNG ĐOÀN THÁNG ${monthStr}/${year}`,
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
                text: `VÀ KẾ HOẠCH CÔNG TÁC THÁNG ${nextMonthStr}/${nextYear}`,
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

          // ─── Phần II: Kết quả hoạt động trong tháng ───
          new Paragraph({
            spacing: { before: 140, after: 80 },
            children: [
              new TextRun({ text: `II. KẾT QUẢ HOẠT ĐỘNG CÔNG ĐOÀN THÁNG ${monthStr}/${year}`, bold: true, size: 26, color: '000000' }),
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
            children: [new TextRun({ text: `+ Hoàn thành thu nộp công đoàn phí tháng ${monthStr}/${year} của ${totalMembers}/${totalMembers} đoàn viên về Công đoàn Trường đúng thời hạn.` })],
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

          // ─── Phần III: Kế hoạch tháng tới ───
          new Paragraph({
            spacing: { before: 140, after: 80 },
            children: [
              new TextRun({ text: `III. KẾ HOẠCH HOẠT ĐỘNG CÔNG ĐOÀN THÁNG ${nextMonthStr}/${nextYear}`, bold: true, size: 26, color: '000000' }),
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
                  children: [new TextRun({ text: `+ Duy trì sinh hoạt Tổ Công đoàn định kỳ tháng ${nextMonthStr}/${nextYear}.` })],
                }),
                new Paragraph({
                  indent: { left: 360 },
                  spacing: { after: 40 },
                  children: [new TextRun({ text: `+ Thu nộp công đoàn phí tháng ${nextMonthStr}/${nextYear}.` })],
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
