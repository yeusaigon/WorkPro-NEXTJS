export interface ScheduleEvent {
  id: string;
  date: string;
  weekday: string;
  start: string | null;
  end: string | null;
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

export const SHEET_ID = '1KErvUkgKwXwgfXdabd_-Z05OnbIgh9iw99eDwWVnJbs';
export const DEFAULT_GID = '387279232';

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

export function parseTime(val: string): string | null {
  const text = cleanText(val).replace('.', ':');
  const matchColon = text.match(/^(\d{1,2})\s*[:hH]\s*(\d{2})$/);
  if (matchColon) {
    const h = parseInt(matchColon[1], 10);
    const m = parseInt(matchColon[2], 10);
    if (h >= 0 && h < 24 && m >= 0 && m < 60) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }
  const matchH = text.match(/^(\d{1,2})\s*[hH]$/);
  if (matchH) {
    const h = parseInt(matchH[1], 10);
    if (h >= 0 && h < 24) {
      return `${String(h).padStart(2, '0')}:00`;
    }
  }
  return null;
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

  for (let i = 0; i < rows.length; i++) {
    const rowNorm = rows[i].map(normalizeNoAccent);
    if (rowNorm.some((c) => c === 'THOI GIAN' || c.startsWith('THOI GIAN'))) {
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
    headerIdx = 1;
  }

  const events: ScheduleEvent[] = [];
  const duties: DutyItem[] = [];
  const peopleSet = new Set<string>();

  let currentDayStr = startDate;
  let currentWeekday = '';

  const dayRegex = /^(Thứ\s*[2-7]|CN|Chủ\s*nhật)\s+(\d{1,2})\s*[-/]\s*(\d{1,2})/i;
  const baseYear = startDate ? parseInt(startDate.slice(0, 4), 10) : new Date().getFullYear();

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
        currentDayStr = `${baseYear}-${String(mon).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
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
      const startTime = parseTime(timeText);
      let endTime: string | null = null;
      if (startTime) {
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
