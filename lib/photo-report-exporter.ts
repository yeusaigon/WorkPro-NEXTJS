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
import {
  type PhotoGroupedItem,
  getWeeksForMonth,
  getWeeksForYear,
  formatPhotoDateGroup,
  cleanEventTitle,
  fetchMonthEventsFromGoogleSheet,
  fetchYearEventsFromGoogleSheet,
  processPhotoEvents,
} from './photo-sheet-fetcher';
import type { PhotoBookingRecord } from './photo-booking-service';
import { PHOTO_STATUS_LABELS } from './photo-booking-constants';

export {
  type PhotoGroupedItem,
  getWeeksForMonth,
  getWeeksForYear,
  formatPhotoDateGroup,
  cleanEventTitle,
  fetchMonthEventsFromGoogleSheet,
  fetchYearEventsFromGoogleSheet,
  processPhotoEvents,
};

export interface PhotoReportConfig {
  year: number;
  month: number; // 1-12
  staffKeyword: string; // 'Tài', 'Trí', 'all', hoặc tên bất kỳ
  authorName: string;
  authorTitle: string;
  docDate: string; // e.g. "TP. Hồ Chí Minh, ngày 02 tháng 07 năm 2026"
  includeOtherActivities: string[];
  nextMonthPlan: string[];
  suggestions: string;
}

/**
 * Tổng hợp chuỗi đoạn văn: - Chụp hình tháng MM/YYYY: [Sự kiện 1] ([ngày]); [Sự kiện 2] ([ngày]); ...
 * Hỗ trợ tùy chọn kèm link Google Photos và số lượng ảnh nếu có
 */
export function buildPhotoReportParagraph(
  items: PhotoGroupedItem[],
  month: number,
  year: number,
  includeLinks: boolean = false
): string {
  const isFullYear = month === 0;
  const periodPrefix = isFullYear
    ? `- Chụp hình năm ${year}:`
    : `- Chụp hình tháng ${String(month).padStart(2, '0')}/${year}:`;
  const selectedItems = items.filter((it) => it.selected && it.title);
  if (selectedItems.length === 0) {
    return `${periodPrefix} Không có sự kiện tác nghiệp phát sinh.`;
  }

  const eventsStr = selectedItems
    .map((it) => {
      let str = `${it.title} ${it.dateDisplay}`;
      if (includeLinks && it.photo_link) {
        const countStr = it.photo_count ? ` (${it.photo_count} ảnh)` : '';
        str += ` [Link ảnh: ${it.photo_link}${countStr}]`;
      }
      return str;
    })
    .join('; ');

  return `${periodPrefix} ${eventsStr}.`;
}

/**
 * Xuất file Word (.docx) chuẩn mẫu của Chuyên viên Nhiếp ảnh ICC
 * Giống 100% mẫu báo cáo Tài_Bao cao thang 06 _KH thang 07 2026 (1).doc
 */
export async function exportPhotoReportDocx(params: {
  month: number;
  year: number;
  photoParagraph: string;
  config: PhotoReportConfig;
}): Promise<Blob> {
  const { month, year, photoParagraph, config } = params;
  const isFullYear = month === 0;
  const monthLabel = String(month).padStart(2, '0');
  const nextMonth = month + 1 > 12 ? 1 : month + 1;
  const nextMonthLabel = String(nextMonth).padStart(2, '0');
  const nextYear = isFullYear || month + 1 > 12 ? year + 1 : year;
  const periodTitleUpper = isFullYear ? `NĂM ${year}` : `THÁNG ${monthLabel}/${year}`;
  const nextPeriodTitleUpper = isFullYear ? `NĂM ${nextYear}` : `THÁNG ${nextMonth}/${nextYear}`;

  // Header Table
  const headerTable = new Table({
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
                children: [
                  new TextRun({
                    text: 'TRƯỜNG ĐH CÔNG NGHIỆP TP.HCM',
                    font: 'Times New Roman',
                    size: 22,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'TRUNG TÂM THÔNG TIN TRUYỀN THÔNG',
                    font: 'Times New Roman',
                    bold: true,
                    size: 22,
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
                    text: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
                    font: 'Times New Roman',
                    bold: true,
                    size: 23,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'Độc lập - Tự do - Hạnh phúc',
                    font: 'Times New Roman',
                    bold: true,
                    size: 24,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: config.docDate || `TP. Hồ Chí Minh, ngày 02 tháng ${nextMonthLabel} năm ${nextYear}`,
                    font: 'Times New Roman',
                    italics: true,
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

  // Tách đoạn văn chụp hình thành tiền tố đậm và danh sách sự kiện
  const match = photoParagraph.match(/^(-\s*Chụp hình (?:tháng\s*\d{2}\/\d{4}|năm\s*\d{4}):)(.*)$/s);
  const photoPrefix = match
    ? match[1]
    : isFullYear
      ? `- Chụp hình năm ${year}:`
      : `- Chụp hình tháng ${monthLabel}/${year}:`;
  const photoBody = match
    ? match[2]
    : photoParagraph.replace(/^-\s*Chụp hình (?:tháng\s*\d{2}\/\d{4}|năm\s*\d{4}):\s*/, '');

  const bodyParagraphs: Paragraph[] = [
    new Paragraph({ children: [] }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `BÁO CÁO HOẠT ĐỘNG ${periodTitleUpper}`,
          bold: true,
          font: 'Times New Roman',
          size: 28,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `VÀ KẾ HOẠCH ${nextPeriodTitleUpper}`,
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    }),
    new Paragraph({ children: [] }),

    // I. BÁO CÁO KẾT QUẢ HOẠT ĐỘNG KỲ
    new Paragraph({
      spacing: { before: 100, after: 80 },
      children: [
        new TextRun({
          text: `I. BÁO CÁO KẾT QUẢ HOẠT ĐỘNG ${periodTitleUpper}`,
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    }),

    // 1. Hoạt động truyền thông
    new Paragraph({
      spacing: { before: 60, after: 60 },
      children: [
        new TextRun({
          text: '1. Hoạt động truyền thông',
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.BOTH,
      spacing: { after: 100, line: 300 },
      indent: { left: 400 },
      children: [
        new TextRun({
          text: photoPrefix,
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
        new TextRun({
          text: photoBody,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    }),

    // 2. Hoạt động hỗ trợ tuyển sinh
    new Paragraph({
      spacing: { before: 80, after: 60 },
      children: [
        new TextRun({
          text: '2. Hoạt động hỗ trợ tuyển sinh',
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    }),

    // 3. Tổ chức sự kiện tại trường
    new Paragraph({
      spacing: { before: 80, after: 60 },
      children: [
        new TextRun({
          text: '3. Tổ chức sự kiện tại trường',
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    }),

    // 4. Hoạt động phối hợp với các đơn vị trong trường
    new Paragraph({
      spacing: { before: 80, after: 60 },
      children: [
        new TextRun({
          text: '4. Hoạt động phối hợp với các đơn vị trong trường',
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    }),

    // 5. Các hoạt động khác
    new Paragraph({
      spacing: { before: 80, after: 60 },
      children: [
        new TextRun({
          text: '5. Các hoạt động khác:',
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    }),
  ];

  // Thêm các hoạt động khác (nếu người dùng có nhập, nếu không thì để trống)
  if (config.includeOtherActivities && config.includeOtherActivities.length > 0) {
    config.includeOtherActivities.forEach((act) => {
      const formatted = act.startsWith('-') ? act : `- ${act}`;
      bodyParagraphs.push(
        new Paragraph({
          indent: { left: 400 },
          spacing: { after: 60, line: 280 },
          children: [
            new TextRun({
              text: formatted,
              font: 'Times New Roman',
              size: 26,
            }),
          ],
        })
      );
    });
  }

  // II. KẾ HOẠCH CÔNG TÁC THÁNG KẾ TIẾP
  bodyParagraphs.push(
    new Paragraph({ children: [] }),
    new Paragraph({
      spacing: { before: 120, after: 80 },
      children: [
        new TextRun({
          text: `II. KẾ HOẠCH CÔNG TÁC THÁNG ${nextMonth} NĂM ${nextYear}`,
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: '1. Hoạt động truyền thông',
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: '2. Hoạt động hỗ trợ tuyển sinh',
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: '3. Tổ chức sự kiện tại trường',
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: '4. Hoạt động phối hợp với các đơn vị trong trường',
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: '5. Các hoạt động khác',
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    })
  );

  // Danh mục chi tiết các công việc kế hoạch (nếu người dùng có nhập, nếu không thì để trống)
  if (config.nextMonthPlan && config.nextMonthPlan.length > 0) {
    config.nextMonthPlan.forEach((item) => {
      const formatted = item.startsWith('-') ? item : `- ${item}`;
      bodyParagraphs.push(
        new Paragraph({
          alignment: AlignmentType.BOTH,
          indent: { left: 400 },
          spacing: { after: 60, line: 280 },
          children: [
            new TextRun({
              text: formatted,
              font: 'Times New Roman',
              size: 26,
            }),
          ],
        })
      );
    });
  }

  // III. MỘT SỐ KIẾN NGHỊ - ĐỀ XUẤT
  bodyParagraphs.push(
    new Paragraph({ children: [] }),
    new Paragraph({
      spacing: { before: 120, after: 80 },
      children: [
        new TextRun({
          text: 'III. MỘT SỐ KIẾN NGHỊ - ĐỀ XUẤT',
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    })
  );

  if (config.suggestions && config.suggestions.trim()) {
    config.suggestions
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((line) => {
        const formatted = line.startsWith('-') ? line : `- ${line}`;
        bodyParagraphs.push(
          new Paragraph({
            indent: { left: 400 },
            spacing: { after: 60, line: 280 },
            children: [
              new TextRun({
                text: formatted,
                font: 'Times New Roman',
                size: 26,
              }),
            ],
          })
        );
      });
  }

  // Khung chữ ký chân trang (nếu có tên tác giả)
  const sigTable = new Table({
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
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'TRUNG TÂM THÔNG TIN TRUYỀN THÔNG',
                    bold: true,
                    font: 'Times New Roman',
                    size: 22,
                  }),
                ],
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
                    text: 'NGƯỜI BÁO CÁO',
                    bold: true,
                    font: 'Times New Roman',
                    size: 22,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: '(Ký và ghi rõ họ tên)',
                    italics: true,
                    font: 'Times New Roman',
                    size: 20,
                  }),
                ],
              }),
              new Paragraph({ children: [new TextRun({ text: '' })] }),
              new Paragraph({ children: [new TextRun({ text: '' })] }),
              new Paragraph({ children: [new TextRun({ text: '' })] }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: config.authorName || 'Hà Hữu Tài',
                    bold: true,
                    font: 'Times New Roman',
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

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1440,
              bottom: 1440,
              left: 1440,
              right: 1440,
            },
          },
        },
        children: [
          headerTable,
          ...bodyParagraphs,
          new Paragraph({ children: [] }),
          sigTable,
        ],
      },
    ],
  });

  return await Packer.toBlob(doc);
}

/**
 * Xuất bảng tính Excel (.xlsx) Thống kê Nhiếp ảnh Sự kiện & Đặt lịch Web (theo tháng hoặc cả năm)
 */
export async function exportPhotoReportExcel(params: {
  month: number; // 0 = cả năm
  year: number;
  items: PhotoGroupedItem[];
  webBookings?: PhotoBookingRecord[];
}): Promise<Blob> {
  const { month, year, items, webBookings = [] } = params;
  const isFullYear = month === 0;
  const mStr = String(month).padStart(2, '0');
  const periodUpper = isFullYear ? `NĂM ${year}` : `THÁNG ${mStr}/${year}`;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Tổ Nhiếp ảnh ICC - IUH';
  wb.created = new Date();

  const borderThin: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  if (isFullYear) {
    const wsSummary = wb.addWorksheet('Tổng hợp 12 Tháng', { views: [{ showGridLines: true }] });
    wsSummary.columns = [
      { width: 10 },
      { width: 18 },
      { width: 18 },
      { width: 18 },
      { width: 18 },
      { width: 18 },
    ];
    wsSummary.mergeCells('A1:F1');
    wsSummary.getCell('A1').value = `TỔNG HỢP TÁC NGHIỆP NHIẾP ẢNH SỰ KIỆN NĂM ${year} - ICC IUH`;
    wsSummary.getCell('A1').font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF1E3A8A' } };
    wsSummary.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
    wsSummary.getRow(1).height = 24;

    const hs = wsSummary.getRow(3);
    hs.values = ['Tháng', 'Kỳ báo cáo', 'Sự kiện Sheet', 'Có Album ảnh', 'Đặt lịch Web', 'Đã trả ảnh Web'];
    hs.height = 24;
    hs.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = borderThin;
    });

    for (let m = 1; m <= 12; m += 1) {
      const mPfx = `${year}-${String(m).padStart(2, '0')}`;
      const mSheetItems = items.filter((it) => it.dates.some((d) => d.startsWith(mPfx)));
      const mMatched = mSheetItems.filter((it) => Boolean(it.photo_link)).length;
      const mWeb = webBookings.filter((b) => b.date?.startsWith(mPfx));
      const mWebDone = mWeb.filter((b) => b.status === 'completed' || Boolean(b.albumUrl)).length;
      const r = wsSummary.getRow(3 + m);
      r.values = [m, `Tháng ${String(m).padStart(2, '0')}/${year}`, mSheetItems.length, mMatched, mWeb.length, mWebDone];
      r.height = 21;
      r.eachCell((cell, col) => {
        cell.border = borderThin;
        cell.font = { name: 'Arial', size: 10 };
        if (col === 1) cell.alignment = { horizontal: 'center', vertical: 'middle' };
        else if (col >= 3) {
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
          cell.numFmt = '#,##0';
        }
      });
    }
  }

  // Sheet: Sự kiện Nhiếp ảnh Google Sheet
  const ws1 = wb.addWorksheet('Sự kiện Nhiếp ảnh', { views: [{ showGridLines: true }] });
  ws1.columns = [
    { width: 7 },
    { width: 22 },
    { width: 48 },
    { width: 24 },
    { width: 12 },
    { width: 42 },
  ];
  ws1.mergeCells('A1:F1');
  ws1.getCell('A1').value = `DANH SÁCH SỰ KIỆN TÁC NGHIỆP NHIẾP ẢNH - ${periodUpper}`;
  ws1.getCell('A1').font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF1E3A8A' } };
  ws1.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  ws1.getRow(1).height = 24;

  const h1 = ws1.getRow(3);
  h1.values = ['STT', 'Thời gian', 'Tên sự kiện', 'Nhân sự phân công', 'Số ảnh', 'Link Album Google Photos'];
  h1.height = 24;
  h1.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = borderThin;
  });

  items.forEach((it, idx) => {
    const r = ws1.getRow(4 + idx);
    r.values = [
      idx + 1,
      it.dateDisplay,
      it.title,
      it.assignedText || 'ICC',
      it.photo_count || 0,
      it.photo_link || '',
    ];
    r.height = 21;
    r.eachCell((cell, col) => {
      cell.border = borderThin;
      cell.font = { name: 'Arial', size: 10 };
      if (col === 1 || col === 2) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else if (col === 5) {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        cell.numFmt = '#,##0';
      } else if (col === 6 && cell.value) {
        cell.font = { name: 'Arial', size: 9, color: { argb: 'FF2563EB' }, underline: true };
      }
    });
  });

  // Sheet: Đặt lịch Web ICC
  const ws2 = wb.addWorksheet('Đặt lịch Web ICC', { views: [{ showGridLines: true }] });
  ws2.columns = [
    { width: 7 },
    { width: 18 },
    { width: 14 },
    { width: 32 },
    { width: 40 },
    { width: 22 },
    { width: 18 },
    { width: 36 },
  ];
  ws2.mergeCells('A1:H1');
  ws2.getCell('A1').value = `PHIẾU ĐẶT LỊCH CHỤP HÌNH TRỰC TUYẾN - ${periodUpper}`;
  ws2.getCell('A1').font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF1E3A8A' } };
  ws2.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  ws2.getRow(1).height = 24;

  const h2 = ws2.getRow(3);
  h2.values = ['STT', 'Mã phiếu', 'Ngày tổ chức', 'Đơn vị đăng ký', 'Sự kiện', 'Phụ trách chụp', 'Trạng thái', 'Link Album ảnh'];
  h2.height = 24;
  h2.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = borderThin;
  });

  webBookings.forEach((b, idx) => {
    const r = ws2.getRow(4 + idx);
    r.values = [
      idx + 1,
      b.refCode,
      `${b.date} (${b.timeStart}-${b.timeEnd})`,
      b.unitName,
      b.eventTitle,
      b.assignedPhotographer || 'Chưa phân công',
      PHOTO_STATUS_LABELS[b.status] || b.status,
      b.albumUrl || '',
    ];
    r.height = 21;
    r.eachCell((cell, col) => {
      cell.border = borderThin;
      cell.font = { name: 'Arial', size: 10 };
      if (col === 1 || col === 2 || col === 3) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else if (col === 8 && cell.value) {
        cell.font = { name: 'Arial', size: 9, color: { argb: 'FF2563EB' }, underline: true };
      }
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
