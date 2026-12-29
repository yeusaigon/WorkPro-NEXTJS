export interface ScheduleEvent {
  id: string;
  date: string;
  weekday: string;
  start: string | null;
  end: string | null;
  hasExplicitEnd?: boolean;
  rawTimeText?: string;
  allDay: boolean;
  location: string;
  title: string;
  assigned: string[];
  registered: string[];
  notes: string;
  isMyEvent: boolean;
}

export interface DutyItem {
  date: string;
  weekday: string;
  period: 'Sáng' | 'Chiều';
  assigned: string[];
  registered: string[];
}

export interface ScheduleMeta {
  title: string;
  week: number | null;
  start: string;
  end: string;
  updated: string;
  sourceUrl: string;
}

export interface SheetWeekInfo {
  gid: string;
  name: string;
  week: number;
  startDate: string; // "DD/MM"
  endDate: string;   // "DD/MM"
}

export const ICC_WEEKS_CATALOG: SheetWeekInfo[] = [
  { gid: '1198073933', name: 'Tuần 53 (28/12-03/01)', week: 53, startDate: '28/12', endDate: '03/01' },
  { gid: '1735724046', name: 'Tuần 52 (21/12-27/12)', week: 52, startDate: '21/12', endDate: '27/12' },
  { gid: '815380681', name: 'Tuần 51 (14/12-20/12)', week: 51, startDate: '14/12', endDate: '20/12' },
  { gid: '714606147', name: 'Tuần 50 (07/12-13/12)', week: 50, startDate: '07/12', endDate: '13/12' },
  { gid: '50511002', name: 'Tuần 49 (30/11-06/12)', week: 49, startDate: '30/11', endDate: '06/12' },
  { gid: '1583548984', name: 'Tuần 48 (23/11-29/11)', week: 48, startDate: '23/11', endDate: '29/11' },
  { gid: '1564334281', name: 'Tuần 47 (16/11-22/11)', week: 47, startDate: '16/11', endDate: '22/11' },
  { gid: '854221709', name: 'Tuần 46 (09/11-15/11)', week: 46, startDate: '09/11', endDate: '15/11' },
  { gid: '387279232', name: 'Tuần 45 (02/11-08/11)', week: 45, startDate: '02/11', endDate: '08/11' },
  { gid: '846525801', name: 'Tuần 44 (26/10-01/11)', week: 44, startDate: '26/10', endDate: '01/11' },
  { gid: '233043314', name: 'Tuần 43 (19/10-25/10)', week: 43, startDate: '19/10', endDate: '25/10' },
  { gid: '276582942', name: 'Tuần 42 (12/10-18/10)', week: 42, startDate: '12/10', endDate: '18/10' },
  { gid: '374023836', name: 'Tuần 41 (05/10-11/10)', week: 41, startDate: '05/10', endDate: '11/10' },
  { gid: '1132975446', name: 'Tuần 40 (28/09-04/10)', week: 40, startDate: '28/09', endDate: '04/10' },
  { gid: '266710528', name: 'Tuần 39 (21/09-27/09)', week: 39, startDate: '21/09', endDate: '27/09' },
  { gid: '268077672', name: 'Tuần 38 (14/09-20/09)', week: 38, startDate: '14/09', endDate: '20/09' },
  { gid: '1859170275', name: 'Tuần 37 (07/09-13/09)', week: 37, startDate: '07/09', endDate: '13/09' },
  { gid: '1413709054', name: 'Tuần 36 (31/08-06/09)', week: 36, startDate: '31/08', endDate: '06/09' },
  { gid: '565675830', name: 'Tuần 35 (24/08-30/08)', week: 35, startDate: '24/08', endDate: '30/08' },
  { gid: '66359624', name: 'Tuần 34 (17/08-23/08)', week: 34, startDate: '17/08', endDate: '23/08' },
  { gid: '1357954918', name: 'Tuần 33 (10/08-16/08)', week: 33, startDate: '10/08', endDate: '16/08' },
  { gid: '1707182543', name: 'Tuần 32 (03/08-09/08)', week: 32, startDate: '03/08', endDate: '09/08' },
  { gid: '2022001762', name: 'Tuần 31 (27/07-02/08)', week: 31, startDate: '27/07', endDate: '02/08' },
  { gid: '344051564', name: 'Tuần 30 (20/07-26/07)', week: 30, startDate: '20/07', endDate: '26/07' },
  { gid: '889753190', name: 'Tuần 29 (13/07-19/07)', week: 29, startDate: '13/07', endDate: '19/07' },
  { gid: '1811390810', name: 'Tuần 28 (06/07-12/07)', week: 28, startDate: '06/07', endDate: '12/07' },
  { gid: '212655712', name: 'Tuần 27 (29/06-05/07)', week: 27, startDate: '29/06', endDate: '05/07' },
  { gid: '1966782453', name: 'Tuần 26 (22/06-28/06)', week: 26, startDate: '22/06', endDate: '28/06' },
  { gid: '2080516898', name: 'Tuần 25 (15/06-21/06)', week: 25, startDate: '15/06', endDate: '21/06' },
  { gid: '682867558', name: 'Tuần 24 (08/06-14/06)', week: 24, startDate: '08/06', endDate: '14/06' },
  { gid: '1700964432', name: 'Tuần 23 (01/06-07/06)', week: 23, startDate: '01/06', endDate: '07/06' },
  { gid: '1104178314', name: 'Tuần 22 (25/05-31/05)', week: 22, startDate: '25/05', endDate: '31/05' },
  { gid: '1616297457', name: 'Tuần 21 (18/05-24/05)', week: 21, startDate: '18/05', endDate: '24/05' },
  { gid: '227863610', name: 'Tuần 20 (11/05-17/05)', week: 20, startDate: '11/05', endDate: '17/05' },
  { gid: '481768397', name: 'Tuần 19 (04/05-10/05)', week: 19, startDate: '04/05', endDate: '10/05' },
  { gid: '2132468406', name: 'Tuần 18 (27/04-03/05)', week: 18, startDate: '27/04', endDate: '03/05' },
  { gid: '1029758032', name: 'Tuần 17 (20/04-26/04)', week: 17, startDate: '20/04', endDate: '26/04' },
  { gid: '1562592780', name: 'Tuần 16 (13/04-19/04)', week: 16, startDate: '13/04', endDate: '19/04' },
  { gid: '858074193', name: 'Tuần 15 (06/04-12/04)', week: 15, startDate: '06/04', endDate: '12/04' },
  { gid: '895059256', name: 'Tuần 14 (30/03-05/04)', week: 14, startDate: '30/03', endDate: '05/04' },
  { gid: '132662830', name: 'Tuần 13 (23/03-29/03)', week: 13, startDate: '23/03', endDate: '29/03' },
  { gid: '298986546', name: 'Tuần 12 (16/03-22/03)', week: 12, startDate: '16/03', endDate: '22/03' },
  { gid: '9539262', name: 'Tuần 11 (09/03-15/03)', week: 11, startDate: '09/03', endDate: '15/03' },
  { gid: '2112959270', name: 'Tuần 10 (02/03-08/03)', week: 10, startDate: '02/03', endDate: '08/03' },
  { gid: '1687521737', name: 'Tuần 09 (23/02-01/03)', week: 9, startDate: '23/02', endDate: '01/03' },
  { gid: '134523457', name: 'Tuần 08 (16/02-22/02)', week: 8, startDate: '16/02', endDate: '22/02' },
  { gid: '136655341', name: 'Tuần 07 (09/02-15/02)', week: 7, startDate: '09/02', endDate: '15/02' },
  { gid: '94692429', name: 'Tuần 06 (02/02-08/02)', week: 6, startDate: '02/02', endDate: '08/02' },
  { gid: '313683370', name: 'Tuần 05 (26/01-01/02)', week: 5, startDate: '26/01', endDate: '01/02' },
  { gid: '314279261', name: 'Tuần 04 (19/01-25/01)', week: 4, startDate: '19/01', endDate: '25/01' },
  { gid: '1716519187', name: 'Tuần 03 (12/01-18/01)', week: 3, startDate: '12/01', endDate: '18/01' },
  { gid: '647847956', name: 'Tuần 02 (05/01-11/01)', week: 2, startDate: '05/01', endDate: '11/01' },
  { gid: '1764299502', name: 'Tuần 01 (28/12-04/01)', week: 1, startDate: '28/12', endDate: '04/01' },
];

/**
 * Tự động tìm tuần trong Google Sheet khớp với ngày hiện tại (hoặc ngày chỉ định).
 * Ví dụ: Ngày 28/11/2026 nằm trong khoảng 23/11 - 29/11 -> Khớp Tuần 48 (GID 1583548984).
 */
export function findWeekByDate(
  target: Date = new Date(),
  catalog: SheetWeekInfo[] = ICC_WEEKS_CATALOG
): SheetWeekInfo {
  const list = catalog.length > 0 ? catalog : ICC_WEEKS_CATALOG;
  const d = target.getDate();
  const m = target.getMonth() + 1; // 1-12
  const y = target.getFullYear();

  const targetTime = new Date(y, m - 1, d).getTime();

  for (const item of list) {
    if (!item.startDate || !item.endDate) continue;
    const [sDay, sMon] = item.startDate.split('/').map(Number);
    const [eDay, eMon] = item.endDate.split('/').map(Number);

    let sYear = y;
    let eYear = y;
    if (sMon === 12 && eMon === 1) {
      if (m === 1) sYear = y - 1;
      else eYear = y + 1;
    }

    const sTime = new Date(sYear, sMon - 1, sDay, 0, 0, 0).getTime();
    const eTime = new Date(eYear, eMon - 1, eDay, 23, 59, 59).getTime();

    if (targetTime >= sTime && targetTime <= eTime) {
      return item;
    }
  }

  // Fallback về tuần đầu tiên mới nhất hoặc Tuần 49
  return list[0] || ICC_WEEKS_CATALOG[0];
}

export const SHEET_ID = '1KErvUkgKwXwgfXdabd_-Z05OnbIgh9iw99eDwWVnJbs';
export const DEFAULT_CURRENT_WEEK = findWeekByDate();
export const DEFAULT_GID = DEFAULT_CURRENT_WEEK.gid; // Tự động là GID của tuần hiện tại (1583548984)

export function cleanText(val: string = ''): string {
  return val.replace(/\u200b/g, '').replace(/\xa0/g, ' ').trim();
}

export function normalizeNoAccent(val: string = ''): string {
  return cleanText(val)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase();
}

export function parseCSVRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let insideQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        currentField += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === ',' && !insideQuotes) {
      currentRow.push(currentField);
      currentField = '';
    } else if ((char === '\r' || char === '\n') && !insideQuotes) {
      if (char === '\r' && nextChar === '\n') i++;
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows;
}

export function splitNames(val: string): string[] {
  if (!val) return [];
  return val
    .split(/[,;\n]/)
    .map((s) => s.trim().replace(/^[.\- ]+|[.\- ]+$/g, ''))
    .filter(Boolean);
}

export const MY_NAME_ALIASES = [
  'A TRI',
  'A. TRI',
  'A.TRI',
  'TRI',
  'PHAN MINH TRI',
  'MINH TRI',
];

export function checkIsMyEvent(assigned: string[], registered: string[]): boolean {
  const allNames = [...assigned, ...registered].map((n) => normalizeNoAccent(n));
  return allNames.some((normName) =>
    MY_NAME_ALIASES.some((alias) => normName === alias || normName.includes(alias))
  );
}

function formatHourMinute(h: number, m: number): string | null {
  if (h < 0 || h >= 24 || m < 0 || m >= 60) return null;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseTimeRange(val: string): {
  start: string | null;
  end: string | null;
  hasExplicitEnd: boolean;
} {
  const text = cleanText(val);
  if (!text) return { start: null, end: null, hasExplicitEnd: false };

  const matches: string[] = [];
  const tokenRegex = /(?:^|[^\d])(\d{1,2})\s*(?:[:hH.]\s*(\d{2})|[hH](?!\d))/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(text)) !== null) {
    const formatted = formatHourMinute(
      parseInt(m[1], 10),
      m[2] !== undefined ? parseInt(m[2], 10) : 0
    );
    if (formatted) {
      matches.push(formatted);
    }
  }

  if (matches.length >= 2) {
    return { start: matches[0], end: matches[1], hasExplicitEnd: true };
  }
  if (matches.length === 1) {
    return { start: matches[0], end: null, hasExplicitEnd: false };
  }
  return { start: null, end: null, hasExplicitEnd: false };
}

export function parseTime(val: string): string | null {
  return parseTimeRange(val).start;
}

export function parseScheduleCSV(csvText: string, gid = DEFAULT_GID): {
  meta: ScheduleMeta;
  events: ScheduleEvent[];
  duties: DutyItem[];
  people: string[];
} {
  const rows = parseCSVRows(csvText);
  if (rows.length < 2) {
    throw new Error('Dữ liệu từ Google Sheet trống hoặc không hợp lệ.');
  }

  let title = 'LỊCH CÔNG TÁC ICC';
  let weekNumber: number | null = null;
  let startDate = '';
  let endDate = '';

  const weekRegex = /TUẦN\s*(\d+)\s*\(?\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*[-–]\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i;

  for (let r = 0; r < Math.min(6, rows.length); r++) {
    for (const cell of rows[r]) {
      const text = cleanText(cell);
      if (text.toUpperCase().includes('LỊCH CÔNG TÁC')) {
        title = text.split('\n')[0].trim() || title;
      }
      const m = text.match(weekRegex) || normalizeNoAccent(text).match(weekRegex);
      if (m) {
        weekNumber = parseInt(m[1], 10);
        const sDay = String(m[2]).padStart(2, '0');
        const sMonth = String(m[3]).padStart(2, '0');
        const sYear = m[4];
        startDate = `${sYear}-${sMonth}-${sDay}`;

        const eDay = String(m[5]).padStart(2, '0');
        const eMonth = String(m[6]).padStart(2, '0');
        const eYear = m[7];
        endDate = `${eYear}-${eMonth}-${eDay}`;
      }
    }
  }

  let headerIdx = -1;
  let colLocation = 2;
  let colProgram = 3;
  let colAssigned = 4;
  let colRegistered = 5;
  let colNotes = 6;

  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    const rowNorm = rows[i].map(normalizeNoAccent);
    if (rowNorm.some((c) => c.includes('THOI GIAN') || c.includes('DIA DIEM') || c.includes('CHUONG TRINH'))) {
      headerIdx = i;
      rows[i].forEach((col, idx) => {
        const n = normalizeNoAccent(col);
        if (n.includes('DIA DIEM')) colLocation = idx;
        else if (n.includes('CHUONG TRINH') || n.includes('NOI DUNG')) colProgram = idx;
        else if (n.includes('PHAN CONG')) colAssigned = idx;
        else if (n.includes('DANG KY')) colRegistered = idx;
        else if (n.includes('GHI CHU')) colNotes = idx;
      });
      break;
    }
  }

  if (headerIdx === -1) {
    headerIdx = 0;
  }

  const events: ScheduleEvent[] = [];
  const duties: DutyItem[] = [];
  const peopleSet = new Set<string>();

  let currentDayStr = startDate;
  let currentWeekday = '';

  const dayRegex = /^(Thứ\s*[2-7]|CN|Chủ\s*nhật)\s+(\d{1,2})\s*[-/]\s*(\d{1,2})/i;
  const baseYear = startDate ? parseInt(startDate.slice(0, 4), 10) : new Date().getFullYear();
  const baseMonth = startDate ? parseInt(startDate.slice(5, 7), 10) : 0;

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    const colDay = cleanText(row[0] || '');

    if (colDay) {
      const m = colDay.match(dayRegex);
      if (m) {
        const rawWd = m[1].toLowerCase();
        currentWeekday = rawWd.includes('cn') || rawWd.includes('chủ') ? 'Chủ nhật' : m[1].replace(/\s+/g, ' ');
        const d = parseInt(m[2], 10);
        const mon = parseInt(m[3], 10);
        const rowYear = baseMonth === 12 && mon === 1 ? baseYear + 1 : baseMonth === 1 && mon === 12 ? baseYear - 1 : baseYear;
        currentDayStr = `${rowYear}-${String(mon).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }

    if (!currentDayStr) continue;

    const timeText = cleanText(row[1] || '');
    const location = cleanText(row[colLocation] || '');
    const program = cleanText(row[colProgram] || '');
    const assigned = splitNames(row[colAssigned] || '');
    const registered = splitNames(row[colRegistered] || '');
    const notes = cleanText(row[colNotes] || '');

    assigned.forEach((p) => peopleSet.add(p));
    registered.forEach((p) => peopleSet.add(p));

    const periodNorm = normalizeNoAccent(timeText);

    if (program) {
      const parsedRange = parseTimeRange(timeText);
      const startTime = parsedRange.start;
      let endTime = parsedRange.end;
      if (startTime && !endTime) {
        const [h, min] = startTime.split(':').map(Number);
        const endH = (h + 2) % 24;
        endTime = `${String(endH).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      }

      const isMine = checkIsMyEvent(assigned, registered);
      const id = `evt_${currentDayStr}_${startTime || 'allday'}_${Math.abs(
        program.split('').reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) | 0, 0)
      )}`;

      events.push({
        id,
        date: currentDayStr,
        weekday: currentWeekday,
        start: startTime,
        end: endTime,
        hasExplicitEnd: parsedRange.hasExplicitEnd,
        rawTimeText: timeText || undefined,
        allDay: startTime === null,
        location,
        title: program,
        assigned,
        registered,
        notes,
        isMyEvent: isMine,
      });
    } else if ((periodNorm === 'SANG' || periodNorm === 'CHIEU') && (assigned.length > 0 || registered.length > 0)) {
      duties.push({
        date: currentDayStr,
        weekday: currentWeekday,
        period: periodNorm === 'SANG' ? 'Sáng' : 'Chiều',
        assigned,
        registered,
      });
    }
  }

  return {
    meta: {
      title,
      week: weekNumber,
      start: startDate,
      end: endDate,
      updated: new Date().toLocaleString('vi-VN'),
      sourceUrl: `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit?gid=${gid}`,
    },
    events,
    duties,
    people: Array.from(peopleSet).sort((a, b) => a.localeCompare(b, 'vi')),
  };
}
