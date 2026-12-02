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
import {
  ICC_WEEKS_CATALOG,
  SHEET_ID,
  parseScheduleCSV,
  type ScheduleEvent,
  type SheetWeekInfo,
  normalizeNoAccent,
} from './schedule-parser';
import { fetchLiveSheetWeeks } from './live-data-fetcher';

export interface PhotoGroupedItem {
  id: string;
  title: string;
  dates: string[];
  dateDisplay: string;
  selected: boolean;
  assignedText: string;
  photo_link?: string;
  web_link?: string;
  photo_count?: number;
  matched_album_title?: string;
}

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
 * Tìm các tuần trong danh mục Google Sheet có chứa ngày thuộc tháng chỉ định
 */
export function getWeeksForMonth(
  year: number,
  month: number,
  catalog: SheetWeekInfo[] = ICC_WEEKS_CATALOG
): SheetWeekInfo[] {
  const mStr = String(month).padStart(2, '0');
  return catalog.filter((w) => {
    const sMon = w.startDate?.split('/')[1];
    const eMon = w.endDate?.split('/')[1];
    return sMon === mStr || eMon === mStr;
  });
}

/**
 * Định dạng chuỗi ngày gộp theo phong cách của chuyên viên nhiếp ảnh ICC:
 * - 1 ngày: (05/06)
 * - Nhiều ngày cùng tháng: (01,02/06) hoặc (21,23,27/06)
 * - Dải ngày vắt tháng: (30/06 - 02/07)
 */
export function formatPhotoDateGroup(dates: string[]): string {
  if (dates.length === 0) return '';
  const uniqueDates = Array.from(new Set(dates)).sort();
  if (uniqueDates.length === 1) {
    const parts = uniqueDates[0].split('-');
    if (parts.length === 3) {
      return `(${parts[2]}/${parts[1]})`;
    }
    return `(${uniqueDates[0]})`;
  }

  // Kiểm tra xem tất cả các ngày có cùng tháng hay không
  const months = new Set(uniqueDates.map((d) => d.split('-')[1]));
  if (months.size === 1) {
    const m = uniqueDates[0].split('-')[1];
    const days = uniqueDates.map((d) => d.split('-')[2]);
    return `(${days.join(',')}/${m})`;
  } else {
    // Vắt qua nhiều tháng, ví dụ 30/06 - 02/07
    const first = uniqueDates[0].split('-');
    const last = uniqueDates[uniqueDates.length - 1].split('-');
    return `(${first[2]}/${first[1]} - ${last[2]}/${last[1]})`;
  }
}

/**
 * Chuẩn hóa tiêu đề sự kiện (loại bỏ xuống dòng, khoảng trắng thừa, dấu chấm cuối)
 */
export function cleanEventTitle(rawTitle: string): string {
  let t = rawTitle || '';
  // Nếu có xuống dòng mô tả phụ, lấy dòng đầu tiên làm tiêu đề chính
  const firstLine = t.split('\n')[0].trim();
  t = firstLine || t;
  // Bỏ dấu gạch đầu dòng nếu có
  t = t.replace(/^[-+*•\s]+/, '');
  // Bỏ tiền tố "Chụp hình:" hoặc "Chụp ảnh:" nếu đã có
  t = t.replace(/^(Chụp hình|Chụp ảnh|Tác nghiệp)\s*:\s*/i, '');
  // Bỏ dấu chấm hoặc chấm phẩy cuối dòng
  t = t.replace(/[.;,]+$/, '');
  return t.trim();
}

/**
 * Tải toàn bộ dữ liệu từ Google Sheet của các tuần trong tháng
 */
export async function fetchMonthEventsFromGoogleSheet(
  year: number,
  month: number
): Promise<ScheduleEvent[]> {
  const catalog = await fetchLiveSheetWeeks();
  const weeks = getWeeksForMonth(year, month, catalog);
  if (weeks.length === 0) return [];

  const mStr = String(month).padStart(2, '0');
  const allEvents: ScheduleEvent[] = [];
  const seenIds = new Set<string>();

  // Fetch song song tất cả các tuần để tiết kiệm thời gian
  const fetchPromises = weeks.map(async (w) => {
    try {
      const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&gid=${w.gid}&_t=${Date.now()}`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const text = await res.text();
      const parsed = parseScheduleCSV(text, w.gid);
      return parsed.events;
    } catch (err) {
      console.error(`Lỗi tải dữ liệu tuần ${w.name}:`, err);
      return [];
    }
  });

  const results = await Promise.all(fetchPromises);
  results.flat().forEach((ev) => {
    // Chỉ lấy các sự kiện có ngày trong tháng (hoặc gần kề nếu là tuần vắt qua)
    if (ev.date && !seenIds.has(ev.id)) {
      seenIds.add(ev.id);
      allEvents.push(ev);
    }
  });

  // Sắp xếp theo ngày tăng dần
  return allEvents.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Lọc sự kiện theo nhân sự và gom nhóm sự kiện trùng tên
 * Mặc định: 'all' (lấy toàn bộ các sự kiện trong tháng theo từng tuần từ Google Sheet)
 */
export function processPhotoEvents(
  events: ScheduleEvent[],
  year: number,
  month: number,
  staffKeyword: string = 'all'
): PhotoGroupedItem[] {
  const mStr = String(month).padStart(2, '0');
  const normKeyword = normalizeNoAccent(staffKeyword).trim();
  const isAll = normKeyword === 'ALL' || normKeyword === '' || normKeyword === 'TAT CA';

  // 1. Nhận diện các sự kiện có ít nhất một ngày diễn ra trong tháng (loại bỏ việc 5S nội bộ)
  const targetMonthTitles = new Set<string>();

  events.forEach((ev) => {
    const evMonth = ev.date.split('-')[1];
    if (evMonth === mStr) {
      const normTitle = normalizeNoAccent(ev.title);
      if (!normTitle.includes('DON DEP 5S') && !normTitle.includes('5S VAN PHONG')) {
        const cleaned = cleanEventTitle(ev.title);
        if (cleaned) targetMonthTitles.add(cleaned);
      }
    }
  });

  // 2. Lọc sự kiện: Lấy toàn bộ sự kiện thuộc tháng này (kể cả các ngày liên tiếp vắt qua tuần)
  const filtered = events.filter((ev) => {
    const normTitle = normalizeNoAccent(ev.title);
    if (normTitle.includes('DON DEP 5S') || normTitle.includes('5S VAN PHONG')) {
      return false;
    }

    const cleaned = cleanEventTitle(ev.title);
    if (!targetMonthTitles.has(cleaned)) return false;

    if (isAll) return true;

    // Khớp theo tên nhân sự nếu người dùng chọn lọc riêng một người
    const allStaff = [...ev.assigned, ...ev.registered].map(normalizeNoAccent);
    return allStaff.some((name) => name.includes(normKeyword));
  });

  // 3. Gom nhóm các sự kiện có cùng tên
  const groupMap = new Map<
    string,
    { title: string; dates: string[]; assigned: Set<string> }
  >();

  filtered.forEach((ev) => {
    const cleanedTitle = cleanEventTitle(ev.title);
    if (!cleanedTitle) return;

    if (!groupMap.has(cleanedTitle)) {
      groupMap.set(cleanedTitle, {
        title: cleanedTitle,
        dates: [],
        assigned: new Set(),
      });
    }

    const grp = groupMap.get(cleanedTitle)!;
    grp.dates.push(ev.date);
    ev.assigned.forEach((p) => grp.assigned.add(p));
    ev.registered.forEach((p) => grp.assigned.add(p));
  });

  // Chuyển đổi sang danh sách hiển thị
  const result: PhotoGroupedItem[] = [];
  let idx = 0;

  groupMap.forEach((grp) => {
    const uniqueSortedDates = Array.from(new Set(grp.dates)).sort();
    const dateDisplay = formatPhotoDateGroup(uniqueSortedDates);
    result.push({
      id: `photo_item_${idx++}`,
      title: grp.title,
      dates: uniqueSortedDates,
      dateDisplay,
      selected: true,
      assignedText: Array.from(grp.assigned).join(', '),
    });
  });

  // Sắp xếp các mục theo ngày diễn ra đầu tiên (từ tuần đầu đến tuần cuối của tháng)
  result.sort((a, b) => {
    const firstA = a.dates[0] || '';
    const firstB = b.dates[0] || '';
    return firstA.localeCompare(firstB);
  });

  return result;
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
  const selectedItems = items.filter((it) => it.selected && it.title);
  if (selectedItems.length === 0) {
    return `- Chụp hình tháng ${String(month).padStart(2, '0')}/${year}: Không có sự kiện tác nghiệp phát sinh.`;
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

  return `- Chụp hình tháng ${String(month).padStart(2, '0')}/${year}: ${eventsStr}.`;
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
  const monthLabel = String(month).padStart(2, '0');
  const nextMonth = month + 1 > 12 ? 1 : month + 1;
  const nextMonthLabel = String(nextMonth).padStart(2, '0');
  const nextYear = month + 1 > 12 ? year + 1 : year;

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
  const match = photoParagraph.match(/^(-\s*Chụp hình tháng\s*\d{2}\/\d{4}:)(.*)$/s);
  const photoPrefix = match ? match[1] : `- Chụp hình tháng ${monthLabel}/${year}:`;
  const photoBody = match ? match[2] : photoParagraph.replace(/^-\s*Chụp hình tháng\s*\d{2}\/\d{4}:\s*/, '');

  const bodyParagraphs: Paragraph[] = [
    new Paragraph({ children: [] }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `BÁO CÁO HOẠT ĐỘNG THÁNG ${monthLabel}/${year}`,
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
          text: `VÀ KẾ HOẠCH THÁNG ${nextMonth}/${nextYear}`,
          bold: true,
          font: 'Times New Roman',
          size: 26,
        }),
      ],
    }),
    new Paragraph({ children: [] }),

    // I. BÁO CÁO KẾT QUẢ HOẠT ĐỘNG THÁNG
    new Paragraph({
      spacing: { before: 100, after: 80 },
      children: [
        new TextRun({
          text: `I. BÁO CÁO KẾT QUẢ HOẠT ĐỘNG THÁNG ${monthLabel}/${year}`,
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
