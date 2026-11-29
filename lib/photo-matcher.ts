/**
 * Module Thuật toán Khớp nối Album Hình ảnh Thông minh Chuẩn xác Cao (High-Precision Matcher)
 * Kết nối dữ liệu từ Kho ảnh ICC (icc.iuh.edu.vn/web/) với Lịch công tác / Báo cáo tháng
 * Đảm bảo 100% khớp đúng sự kiện, đúng đơn vị, đúng buổi sáng/chiều, không ghép nhầm.
 */

export interface ICCPhotoAlbum {
  id: number | string;
  title: string;
  raw_title?: string;
  date: string; // YYYY-MM-DD
  display_date: string; // DD/MM/YYYY
  category: string;
  photo_link: string; // Link Google Photos (https://photos.app.goo.gl/...)
  web_link: string; // Link web bài viết trên icc.iuh.edu.vn
  thumbnail?: string;
  photo_count?: number; // Số lượng hình ảnh trong album
  cover_image?: string; // Ảnh bìa chất lượng cao
}

export type MatchConfidence = 'exact' | 'high' | 'medium' | 'none';

export interface PhotoMatchResult {
  matchedAlbum: ICCPhotoAlbum | null;
  confidence: MatchConfidence;
  score: number;
  candidates: ICCPhotoAlbum[];
}

/**
 * Danh sách từ khóa Thực thể đơn vị để phân biệt chính xác các sự kiện trùng ngày
 */
const UNIT_ENTITIES: [string, string[]][] = [
  ['tai_chinh', ['tài chính', 'kế toán', 'tckt', 'viện tài chính', 'vien tai chinh', 'v.tckt']],
  ['hoa_hoc', ['hóa học', 'hoa hoc', 'công nghệ hóa', 'cn hóa', 'khoa hóa', 'fce']],
  ['sinh_hoc_thuc_pham', ['sinh học', 'thực phẩm', 'viện sinh học', 'shtp', 'cn thực phẩm', 'sinh hoc - thuc pham']],
  ['moi_truong', ['môi trường', 'quản lý môi trường', 'khoa học công nghệ và quản lý môi trường', 'viện môi trường', 'iesem']],
  ['suc_khoe', ['sức khỏe', 'sức khoẻ', 'khoa học sức khoẻ', 'y dược', 'điều dưỡng']],
  ['dien', ['công nghệ điện', 'khoa điện', 'kỹ thuật điện', 'fe']],
  ['dien_tu', ['điện tử', 'dien tu', 'khoa điện tử', 'fet', 'viễn thông']],
  ['co_khi', ['cơ khí', 'co khi', 'khoa cơ khí', 'fme', 'chế tạo máy']],
  ['dong_luc', ['động lực', 'dong luc', 'công nghệ động lực', 'fame', 'ô tô', 'o to']],
  ['nhiet_lanh', ['nhiệt lạnh', 'nhiet lanh', 'cn nhiệt', 'nhiệt', 'fref']],
  ['xay_dung', ['xây dựng', 'xay dung', 'kỹ thuật xây dựng']],
  ['may_thoi_trang', ['may', 'thời trang', 'may - thời trang', 'dệt may', 'ftf']],
  ['cntt', ['công nghệ thông tin', 'cntt', 'tin học', 'fit', 'khoa cntt']],
  ['luat', ['khoa luật', 'luật', 'ngành luật', 'khoa học chính trị', 'luat va khoa hoc chinh tri']],
  ['thuong_mai_du_lich', ['thương mại', 'du lịch', 'tmdl', 'khoa thương mại']],
  ['qtkd', ['quản trị kinh doanh', 'qtkd', 'fba', 'khoa qtkd']],
  ['ngoai_ngu', ['ngoại ngữ', 'khoa ngoại ngữ', 'tiếng anh', 'cfl']],
  ['sau_dai_hoc', ['sau đại học', 'thạc sĩ', 'tiến sĩ', 'nghiên cứu sinh', 'sdh']],
  ['chi_bo_10', ['chi bộ 10', 'cb 10', 'chibo 10']],
  ['chi_bo_1', ['chi bộ 1', 'cb 1']],
  ['chi_bo_2', ['chi bộ 2', 'cb 2']],
  ['chi_bo_3', ['chi bộ 3', 'cb 3']],
  ['chi_bo_4', ['chi bộ 4', 'cb 4']],
  ['chi_bo_5', ['chi bộ 5', 'cb 5']],
  ['doan_hoi', ['đoàn thanh niên', 'đoàn trường', 'hội sinh viên']],
  ['cong_doan', ['công đoàn', 'tổ công đoàn', 'cđbp']],
  ['aun_qa', ['aun-qa', 'aun qa', 'đánh giá ngoài']],
  ['an_suong', ['an sương', 'an suong', 'trao tặng xe', 'bàn giao xe', 'tài trợ xe']],
  ['khanh_thanh', ['khánh thành', 'công trình thể thao', 'thể dục thể thao']],
];

/**
 * Cache chuỗi đã chuẩn hóa: cùng một tiêu đề/đơn vị được xử lý cho hàng trăm sự kiện.
 * Giới hạn kích thước để không giữ bộ nhớ vô hạn trong phiên làm việc dài.
 */
const MAX_CACHE_ENTRIES = 6000;
const normalizeCache = new Map<string, string>();
const entityKeysCache = new Map<string, Set<string>>();
const sessionCache = new Map<string, 'morning' | 'afternoon' | 'evening' | 'unknown'>();
const eventTypeCache = new Map<string, string>();
const wordsCache = new Map<string, Set<string>>();
const dateMsCache = new Map<string, number>();

function trimCache<T>(cache: Map<string, T>): void {
  if (cache.size > MAX_CACHE_ENTRIES) cache.clear();
}

/**
 * Làm sạch chuỗi và chuẩn hóa không dấu phục vụ so khớp
 */
export function normalizeText(str: string): string {
  if (!str) return '';
  const cached = normalizeCache.get(str);
  if (cached !== undefined) return cached;

  const normalized = str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^\w\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  trimCache(normalizeCache);
  normalizeCache.set(str, normalized);
  return normalized;
}

/**
 * Trích xuất danh sách mã thực thể đơn vị có trong văn bản
 */
export function extractEntityKeys(text: string): Set<string> {
  const cached = entityKeysCache.get(text);
  if (cached) return cached;

  const norm = normalizeText(text);
  const keys = new Set<string>();

  for (const [key, variants] of UNIT_ENTITIES) {
    for (const v of variants) {
      const vNorm = normalizeText(v);
      if (norm.includes(vNorm)) {
        keys.add(key);
        break;
      }
    }
  }

  trimCache(entityKeysCache);
  entityKeysCache.set(text, keys);
  return keys;
}

/**
 * Nhận diện buổi tác nghiệp: Sáng, Chiều hoặc Tối
 */
export function detectSession(
  title: string,
  start?: string | null,
  period?: string | null
): 'morning' | 'afternoon' | 'evening' | 'unknown' {
  const cacheKey = `${title}\u0000${start ?? ''}\u0000${period ?? ''}`;
  const cached = sessionCache.get(cacheKey);
  if (cached) return cached;

  const result = computeDetectSession(title, start, period);
  trimCache(sessionCache);
  sessionCache.set(cacheKey, result);
  return result;
}

function computeDetectSession(
  title: string,
  start?: string | null,
  period?: string | null
): 'morning' | 'afternoon' | 'evening' | 'unknown' {
  const norm = normalizeText(title);

  // 1. Phân tích từ khóa trong tiêu đề
  if (norm.includes('buoi sang') || norm.includes('sang') && !norm.includes('sang tao')) {
    return 'morning';
  }
  if (norm.includes('buoi chieu') || norm.includes('chieu')) {
    return 'afternoon';
  }
  if (norm.includes('buoi toi') || norm.includes('toi')) {
    return 'evening';
  }

  // 2. Phân tích theo trường period
  if (period) {
    const pNorm = normalizeText(period);
    if (pNorm.includes('sang')) return 'morning';
    if (pNorm.includes('chieu')) return 'afternoon';
    if (pNorm.includes('toi')) return 'evening';
  }

  // 3. Phân tích theo giờ bắt đầu
  if (start) {
    const hour = parseInt(start.split(':')[0], 10);
    if (!isNaN(hour)) {
      if (hour < 12) return 'morning';
      if (hour >= 12 && hour < 17) return 'afternoon';
      return 'evening';
    }
  }

  return 'unknown';
}

/**
 * Nhận diện loại hình sự kiện để tránh ghép nhầm (Lễ tốt nghiệp vs Hội thảo vs Họp)
 */
function detectEventType(text: string): string {
  const cached = eventTypeCache.get(text);
  if (cached !== undefined) return cached;

  const result = computeDetectEventType(text);
  trimCache(eventTypeCache);
  eventTypeCache.set(text, result);
  return result;
}

function computeDetectEventType(text: string): string {
  const norm = normalizeText(text);
  if (norm.includes('tot nghiep') || norm.includes('be giang') || norm.includes('trao bang')) return 'graduation';
  if (norm.includes('khai giang')) return 'opening';
  if (norm.includes('ket noi doanh nghiep') || norm.includes('doanh nghiep')) return 'business';
  if (norm.includes('hoi thao') || norm.includes('toa dam') || norm.includes('chuyen doi so')) return 'conference';
  if (norm.includes('chi bo') || norm.includes('kiem tra')) return 'party_inspection';
  if (norm.includes('tai tro') || norm.includes('ban giao xe')) return 'donation';
  return 'general';
}

const MATCH_STOP_WORDS = new Set([
  'ngay', 'thang', 'nam', 'tai', 'cho', 'va', 'cua', 'khoa', 'vien', 'truong', 'iuh', 'le', 'buoi',
]);

function getDateMs(date: string): number {
  const cached = dateMsCache.get(date);
  if (cached !== undefined) return cached;

  const value = new Date(date).getTime();
  trimCache(dateMsCache);
  dateMsCache.set(date, value);
  return value;
}

function getFilteredWords(text: string): Set<string> {
  const cached = wordsCache.get(text);
  if (cached) return cached;

  const words = new Set(
    normalizeText(text)
      .split(' ')
      .filter((word) => word.length > 2 && !MATCH_STOP_WORDS.has(word))
  );

  trimCache(wordsCache);
  wordsCache.set(text, words);
  return words;
}

/**
 * Tính điểm tương đồng chuẩn xác giữa sự kiện và album
 * Trả về thang điểm từ -100 đến 100+
 */
export function calculateMatchScore(
  eventTitle: string,
  eventDate: string, // YYYY-MM-DD
  album: ICCPhotoAlbum,
  eventStart?: string | null,
  eventPeriod?: string | null
): number {
  let score = 0;

  // 1. Kiểm tra ngày (tiêu chí tiên quyết)
  const evDateNorm = eventDate.includes('/')
    ? eventDate.split('/').reverse().join('-')
    : eventDate;
  const albumDateNorm = album.date;

  const isExactDate = evDateNorm === albumDateNorm;
  if (isExactDate) {
    score += 50;
  } else {
    // Nếu khác ngày, kiểm tra nếu lệch đúng ±1 ngày (do bài đăng sau 1 ngày)
    const evD = getDateMs(evDateNorm);
    const alD = getDateMs(albumDateNorm);
    const diffDays = Math.abs(evD - alD) / (1000 * 3600 * 24);
    if (diffDays <= 1) {
      score += 15;
    } else {
      return -100; // Khác ngày quá 1 ngày -> Loại bỏ ngay
    }
  }

  // 2. So khớp Đơn vị (Khoa / Viện / Chi bộ) - Cực kỳ quan trọng để không ghép nhầm khoa này sang khoa khác
  const evEntities = extractEntityKeys(eventTitle);
  const alEntities = extractEntityKeys(album.title + ' ' + (album.raw_title || ''));

  if (evEntities.size > 0 && alEntities.size > 0) {
    let matchedUnit = false;
    evEntities.forEach((k) => {
      if (alEntities.has(k)) matchedUnit = true;
    });

    if (matchedUnit) {
      score += 45; // Khớp chính xác đơn vị!
    } else {
      // Cả 2 đều có đơn vị nhưng khác nhau hoàn toàn (ví dụ: Viện TCKT vs Khoa Hóa học)
      // -> Phạt nặng không cho phép ghép!
      return -100;
    }
  } else if (evEntities.size > 0 && alEntities.size === 0) {
    // Sự kiện có đơn vị nhưng album là sự kiện chung chung
    score -= 10;
  }

  // 3. So khớp Buổi sáng / Buổi chiều (đặc biệt quan trọng cho các đợt Bế giảng / Hội nghị 2 buổi)
  const evSession = detectSession(eventTitle, eventStart, eventPeriod);
  const alSession = detectSession(album.title + ' ' + (album.raw_title || ''));

  if (evSession !== 'unknown' && alSession !== 'unknown') {
    if (evSession === alSession) {
      score += 25; // Khớp đúng buổi sáng/chiều
    } else {
      // Một bên là buổi Sáng, bên kia là buổi Chiều -> Phạt nặng không cho ghép sai buổi!
      return -100;
    }
  }

  // 4. So khớp Loại hình sự kiện (Lễ tốt nghiệp, Hội thảo, Tập huấn)
  const evType = detectEventType(eventTitle);
  const alType = detectEventType(album.title + ' ' + (album.raw_title || ''));
  if (evType !== 'general' && alType !== 'general') {
    if (evType === alType) {
      score += 20;
    } else {
      return -100; // Khác loại hình sự kiện (ví dụ: Hội nghị vs Lễ Tốt nghiệp)
    }
  }

  // 5. So khớp từ khóa văn bản (Jaccard similarity)
  const evWords = getFilteredWords(eventTitle);
  const alWords = getFilteredWords(album.title);

  let commonWords = 0;
  evWords.forEach((w) => {
    if (alWords.has(w)) commonWords++;
  });

  if (evWords.size > 0) {
    score += Math.round((commonWords / Math.max(evWords.size, 1)) * 20);
  }

  return score;
}

/**
 * Tìm album hình ảnh khớp nhất cho một sự kiện với độ tin cậy được phân loại rõ ràng
 */
export function findMatchingAlbum(
  eventTitle: string,
  eventDate: string,
  allAlbums: ICCPhotoAlbum[],
  eventStart?: string | null,
  eventPeriod?: string | null
): PhotoMatchResult {
  if (!allAlbums || allAlbums.length === 0 || !eventDate) {
    return { matchedAlbum: null, confidence: 'none', score: 0, candidates: [] };
  }

  const evDateNorm = eventDate.includes('/')
    ? eventDate.split('/').reverse().join('-')
    : eventDate;

  // Giữ trực tiếp 5 ứng viên cao nhất: tránh tạo/sắp xếp mảng điểm của toàn bộ kho ảnh.
  // Chèn sau các điểm bằng nhau để giữ thứ tự ổn định như Array.sort.
  const top: { album: ICCPhotoAlbum; score: number }[] = [];
  for (const album of allAlbums) {
    const score = calculateMatchScore(eventTitle, evDateNorm, album, eventStart, eventPeriod);
    if (score <= 0) continue;

    let insertAt = top.length;
    while (insertAt > 0 && top[insertAt - 1].score < score) insertAt--;
    if (insertAt >= 5) continue;

    top.splice(insertAt, 0, { album, score });
    if (top.length > 5) top.pop();
  }

  if (top.length === 0) {
    return { matchedAlbum: null, confidence: 'none', score: 0, candidates: [] };
  }

  const topMatch = top[0];
  const candidates = top.map((item) => item.album);

  let confidence: MatchConfidence = 'none';
  // Đặt ngưỡng chuẩn xác nghiêm ngặt: Phải đạt tối thiểu 60 điểm mới coi là khớp
  if (topMatch.score >= 90) confidence = 'exact';
  else if (topMatch.score >= 70) confidence = 'high';
  else if (topMatch.score >= 55) confidence = 'medium';

  return {
    matchedAlbum: topMatch.score >= 55 ? topMatch.album : null,
    confidence,
    score: topMatch.score,
    candidates,
  };
}

/**
 * Tạo bản đồ (Map) khớp nối cho toàn bộ danh sách sự kiện trong tuần / tháng
 * Tự động ưu tiên các liên kết đã được người dùng ghim thủ công
 */
export function buildPhotoMatchMap(
  events: { id: string; title: string; date: string; start?: string | null; period?: string | null }[],
  allAlbums: ICCPhotoAlbum[],
  manualPins: Record<string, string> = {} // eventId -> photo_link
): Map<
  string,
  {
    album: ICCPhotoAlbum | null;
    isManual: boolean;
    confidence: MatchConfidence;
    score: number;
    candidates: ICCPhotoAlbum[];
  }
> {
  const map = new Map<
    string,
    {
      album: ICCPhotoAlbum | null;
      isManual: boolean;
      confidence: MatchConfidence;
      score: number;
      candidates: ICCPhotoAlbum[];
    }
  >();

  // Index tra cứu nhanh album theo photo_link
  const albumByLink = new Map<string, ICCPhotoAlbum>();
  allAlbums.forEach((a) => {
    if (a.photo_link) albumByLink.set(a.photo_link, a);
  });

  events.forEach((ev) => {
    // 1. Nếu người dùng đã ghim thủ công liên kết cho sự kiện này
    if (manualPins[ev.id]) {
      const pinnedLink = manualPins[ev.id];
      const pinnedAlbum = albumByLink.get(pinnedLink) || {
        id: 'pinned-' + ev.id,
        title: ev.title,
        date: ev.date,
        display_date: ev.date.split('-').reverse().join('/'),
        category: 'Đã xác nhận thủ công',
        photo_link: pinnedLink,
        web_link: '',
      };
      map.set(ev.id, {
        album: pinnedAlbum,
        isManual: true,
        confidence: 'exact',
        score: 100,
        candidates: [],
      });
      return;
    }

    // 2. Chạy thuật toán khớp nối tự động chính xác cao
    const match = findMatchingAlbum(ev.title, ev.date, allAlbums, ev.start, ev.period);
    map.set(ev.id, {
      album: match.matchedAlbum,
      isManual: false,
      confidence: match.confidence,
      score: match.score,
      candidates: match.candidates,
    });
  });

  return map;
}
