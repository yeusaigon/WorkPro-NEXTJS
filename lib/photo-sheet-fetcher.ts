import {
  ICC_WEEKS_CATALOG,
  SHEET_ID,
  parseScheduleCSV,
  type ScheduleEvent,
  type SheetWeekInfo,
  normalizeNoAccent,
} from './schedule-parser';
import { fetchLiveSheetWeeks } from './live-data-fetcher';
import { getSitePortalConfig } from './site-config-service';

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

/**
 * Tìm các tuần trong danh mục Google Sheet có chứa ngày thuộc tháng & năm chỉ định.
 */
export function getWeeksForMonth(
  year: number,
  month: number,
  catalog: SheetWeekInfo[] = ICC_WEEKS_CATALOG
): SheetWeekInfo[] {
  const mStr = String(month).padStart(2, '0');
  const yStr = String(year);
  return catalog.filter((w) => {
    const startParts = w.startDate?.split('/') || [];
    const endParts = w.endDate?.split('/') || [];
    const sMon = startParts[1];
    const eMon = endParts[1];
    const sYear = startParts[2];
    const eYear = endParts[2];

    const matchMonth = sMon === mStr || eMon === mStr;
    if (!matchMonth) return false;
    if (sYear || eYear) {
      return sYear === yStr || eYear === yStr;
    }
    return true;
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

  const months = new Set(uniqueDates.map((d) => d.split('-')[1]));
  if (months.size === 1) {
    const m = uniqueDates[0].split('-')[1];
    const days = uniqueDates.map((d) => d.split('-')[2]);
    return `(${days.join(',')}/${m})`;
  }
  const first = uniqueDates[0].split('-');
  const last = uniqueDates[uniqueDates.length - 1].split('-');
  return `(${first[2]}/${first[1]} - ${last[2]}/${last[1]})`;
}

/**
 * Chuẩn hóa tiêu đề sự kiện (loại bỏ xuống dòng, khoảng trắng thừa, dấu chấm cuối)
 */
export function cleanEventTitle(rawTitle: string): string {
  let t = rawTitle || '';
  const firstLine = t.split('\n')[0].trim();
  t = firstLine || t;
  t = t.replace(/^[-+*•\s]+/, '');
  t = t.replace(/^(Chụp hình|Chụp ảnh|Tác nghiệp)\s*:\s*/i, '');
  t = t.replace(/[.;,]+$/, '');
  return t.trim();
}

/**
 * Tìm tất cả các tuần trong danh mục Google Sheet thuộc năm chỉ định.
 */
export function getWeeksForYear(
  year: number,
  catalog: SheetWeekInfo[] = ICC_WEEKS_CATALOG
): SheetWeekInfo[] {
  const yStr = String(year);
  return catalog.filter((w) => {
    const startParts = w.startDate?.split('/') || [];
    const endParts = w.endDate?.split('/') || [];
    const sYear = startParts[2];
    const eYear = endParts[2];
    if (sYear || eYear) {
      return sYear === yStr || eYear === yStr;
    }
    return true;
  });
}

/**
 * Tải toàn bộ dữ liệu từ Google Sheet của các tuần trong tháng/năm
 */
export async function fetchMonthEventsFromGoogleSheet(
  year: number,
  month: number
): Promise<ScheduleEvent[]> {
  const [catalog, portalCfg] = await Promise.all([
    fetchLiveSheetWeeks(),
    getSitePortalConfig().catch(() => null),
  ]);
  const activeSheetId = portalCfg?.dataSources?.scheduleSheetId || SHEET_ID;
  const weeks = getWeeksForMonth(year, month, catalog);
  if (weeks.length === 0) return [];

  const allEvents: ScheduleEvent[] = [];
  const seenIds = new Set<string>();

  const fetchPromises = weeks.map(async (w) => {
    try {
      const url = `https://docs.google.com/spreadsheets/d/${activeSheetId}/gviz/tq?tqx=out:csv&gid=${w.gid}&_t=${Date.now()}`;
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
    if (ev.date && !seenIds.has(ev.id)) {
      seenIds.add(ev.id);
      allEvents.push(ev);
    }
  });

  return allEvents.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Tải dữ liệu cả năm từ Google Sheet theo batch nhỏ (tránh quá tải request)
 */
export async function fetchYearEventsFromGoogleSheet(
  year: number
): Promise<ScheduleEvent[]> {
  const [catalog, portalCfg] = await Promise.all([
    fetchLiveSheetWeeks(),
    getSitePortalConfig().catch(() => null),
  ]);
  const activeSheetId = portalCfg?.dataSources?.scheduleSheetId || SHEET_ID;
  const weeks = getWeeksForYear(year, catalog);
  if (weeks.length === 0) return [];

  const allEvents: ScheduleEvent[] = [];
  const seenIds = new Set<string>();
  const BATCH_SIZE = 6;

  for (let i = 0; i < weeks.length; i += BATCH_SIZE) {
    const batch = weeks.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (w) => {
        try {
          const url = `https://docs.google.com/spreadsheets/d/${activeSheetId}/gviz/tq?tqx=out:csv&gid=${w.gid}&_t=${Date.now()}`;
          const res = await fetch(url);
          if (!res.ok) return [];
          const text = await res.text();
          return parseScheduleCSV(text, w.gid).events;
        } catch {
          return [];
        }
      })
    );
    results.flat().forEach((ev) => {
      if (ev.date && !seenIds.has(ev.id)) {
        seenIds.add(ev.id);
        allEvents.push(ev);
      }
    });
  }

  return allEvents.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Lọc sự kiện theo nhân sự & tháng/năm, sau đó gom nhóm sự kiện trùng tên
 */
export function processPhotoEvents(
  events: ScheduleEvent[],
  year: number,
  month: number,
  staffKeyword: string = 'all'
): PhotoGroupedItem[] {
  const isFullYear = month === 0;
  const mStr = String(month).padStart(2, '0');
  const yStr = String(year);
  const normKeyword = normalizeNoAccent(staffKeyword).trim();
  const isAll = normKeyword === 'ALL' || normKeyword === '' || normKeyword === 'TAT CA';

  const targetMonthTitles = new Set<string>();

  events.forEach((ev) => {
    const [evYear, evMonth] = ev.date.split('-');
    const yearMatches = !evYear || evYear === yStr;
    const monthMatches = isFullYear || evMonth === mStr;
    if (yearMatches && monthMatches) {
      const normTitle = normalizeNoAccent(ev.title);
      if (!normTitle.includes('DON DEP 5S') && !normTitle.includes('5S VAN PHONG')) {
        const cleaned = cleanEventTitle(ev.title);
        if (cleaned) targetMonthTitles.add(cleaned);
      }
    }
  });

  const filtered = events.filter((ev) => {
    const normTitle = normalizeNoAccent(ev.title);
    if (normTitle.includes('DON DEP 5S') || normTitle.includes('5S VAN PHONG')) {
      return false;
    }

    const cleaned = cleanEventTitle(ev.title);
    if (!targetMonthTitles.has(cleaned)) return false;

    if (isAll) return true;

    const allStaff = [...ev.assigned, ...ev.registered].map(normalizeNoAccent);
    return allStaff.some((name) => name.includes(normKeyword));
  });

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

  result.sort((a, b) => {
    const firstA = a.dates[0] || '';
    const firstB = b.dates[0] || '';
    return firstA.localeCompare(firstB);
  });

  return result;
}

/**
 * Tổng hợp chuỗi đoạn văn: - Chụp hình tháng MM/YYYY: [Sự kiện 1] ([ngày]); [Sự kiện 2] ([ngày]); ...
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
