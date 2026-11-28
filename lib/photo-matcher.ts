/**
 * Module Thuật toán Khớp nối Album Hình ảnh Thông minh
 * Kết nối dữ liệu từ Kho ảnh ICC (icc.iuh.edu.vn/web/) với Lịch công tác / Báo cáo tháng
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

export interface PhotoMatchResult {
  matchedAlbum: ICCPhotoAlbum | null;
  confidence: 'exact' | 'high' | 'medium' | 'none';
  score: number;
  candidates: ICCPhotoAlbum[];
}

/**
 * Danh sách từ khóa Thực thể đơn vị để phân biệt chính xác các sự kiện trùng ngày
 */
const UNIT_ENTITIES: [string, string[]][] = [
  ['hoa_hoc', ['hóa học', 'hoa hoc', 'công nghệ hóa', 'cn hóa', 'cn hoa']],
  ['tai_chinh', ['tài chính', 'tai chinh', 'kế toán', 'ke toan', 'tckt']],
  ['nhiet_lanh', ['nhiệt lạnh', 'nhiet lanh', 'cn nhiệt', 'nhiet']],
  ['dien', ['công nghệ điện', 'khoa điện', 'khoa dien', 'kỹ thuật điện']],
  ['dien_tu', ['điện tử', 'dien tu', 'khoa điện tử', 'fet']],
  ['co_khi', ['cơ khí', 'co khi', 'khoa cơ khí', 'fme']],
  ['dong_luc', ['động lực', 'dong luc', 'công nghệ động lực', 'fame', 'ô tô', 'o to']],
  ['xay_dung', ['xây dựng', 'xay dung', 'kỹ thuật xây dựng']],
  ['may_thoi_trang', ['may', 'thời trang', 'thoi trang', 'may - thời trang']],
  ['cntt', ['công nghệ thông tin', 'cntt', 'tin học', 'fit']],
  ['luat', ['khoa luật', 'luật', 'ngành luật']],
  ['thuong_mai_du_lich', ['thương mại', 'du lịch', 'tmdl']],
  ['qtkd', ['quản trị kinh doanh', 'qtkd', 'fba']],
  ['ngoai_ngu', ['ngoại ngữ', 'khoa ngoại ngữ', 'tiếng anh']],
  ['sau_dai_hoc', ['sau đại học', 'thạc sĩ', 'tiến sĩ', 'nghiên cứu sinh']],
  ['chi_bo_10', ['chi bộ 10', 'cb 10', 'chibo 10']],
  ['chi_bo_1', ['chi bộ 1', 'cb 1']],
  ['chi_bo_2', ['chi bộ 2', 'cb 2']],
  ['chi_bo_3', ['chi bộ 3', 'cb 3']],
  ['chi_bo_4', ['chi bộ 4', 'cb 4']],
  ['chi_bo_5', ['chi bộ 5', 'cb 5']],
  ['doan_hoi', ['đoàn thanh niên', 'đoàn trường', 'hội sinh viên']],
  ['cong_doan', ['công đoàn', 'tổ công đoàn', 'cđbp']],
  ['aun_qa', ['aun-qa', 'aun qa', 'đánh giá ngoài']],
  ['trao_tang_xe', ['trao tặng xe', 'agribank', 'xe ô tô', 'tài trợ xe']],
  ['khanh_thanh', ['khánh thành', 'công trình thể thao', 'thể dục thể thao']],
];

/**
 * Làm sạch chuỗi và chuẩn hóa không dấu phục vụ so khớp
 */
export function normalizeText(str: string): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^\w\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Trích xuất danh sách mã thực thể đơn vị có trong văn bản
 */
function extractEntityKeys(text: string): Set<string> {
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

  return keys;
}

/**
 * Tính điểm tương đồng giữa sự kiện công tác và album hình ảnh
 */
export function calculateMatchScore(
  eventTitle: string,
  eventDate: string, // YYYY-MM-DD hoặc DD/MM/YYYY
  album: ICCPhotoAlbum
): number {
  let score = 0;

  // 1. Kiểm tra ngày (Trọng số cao nhất)
  const evDateNorm = eventDate.includes('/')
    ? eventDate.split('/').reverse().join('-')
    : eventDate;
  const albumDateNorm = album.date;

  const isExactDate = evDateNorm === albumDateNorm;
  if (isExactDate) {
    score += 50;
  } else {
    // Nếu khác ngày, trừ điểm nặng hoặc kiểm tra nếu lệch ±1 ngày
    const evD = new Date(evDateNorm).getTime();
    const alD = new Date(albumDateNorm).getTime();
    const diffDays = Math.abs(evD - alD) / (1000 * 3600 * 24);
    if (diffDays <= 1) {
      score += 15;
    } else {
      return 0; // Khác ngày quá 1 ngày -> Không xét
    }
  }

  // 2. So khớp Thực thể đơn vị (Khoa / Viện / Chi bộ / Dự án)
  const evEntities = extractEntityKeys(eventTitle);
  const alEntities = extractEntityKeys(album.title + ' ' + (album.raw_title || ''));

  let matchedEntities = 0;
  evEntities.forEach((k) => {
    if (alEntities.has(k)) {
      matchedEntities++;
      score += 35; // Khớp đúng khoa/viện trong cùng ngày
    }
  });

  // 3. So khớp từ khóa văn bản (Jaccard word overlap)
  const evWords = new Set(
    normalizeText(eventTitle)
      .split(' ')
      .filter((w) => w.length > 2 && !['ngay', 'thang', 'nam', 'tai', 'cho', 'va', 'cua', 'khoa', 'vien', 'truong'].includes(w))
  );

  const alWords = new Set(
    normalizeText(album.title)
      .split(' ')
      .filter((w) => w.length > 2 && !['ngay', 'thang', 'nam', 'tai', 'cho', 'va', 'cua', 'khoa', 'vien', 'truong'].includes(w))
  );

  let commonWords = 0;
  evWords.forEach((w) => {
    if (alWords.has(w)) commonWords++;
  });

  if (evWords.size > 0) {
    score += Math.round((commonWords / Math.max(evWords.size, 1)) * 25);
  }

  return score;
}

/**
 * Tìm album hình ảnh khớp nhất cho một sự kiện
 */
export function findMatchingAlbum(
  eventTitle: string,
  eventDate: string,
  allAlbums: ICCPhotoAlbum[]
): PhotoMatchResult {
  if (!allAlbums || allAlbums.length === 0 || !eventDate) {
    return { matchedAlbum: null, confidence: 'none', score: 0, candidates: [] };
  }

  const evDateNorm = eventDate.includes('/')
    ? eventDate.split('/').reverse().join('-')
    : eventDate;

  // Lọc các album cùng ngày hoặc lệch tối đa 1 ngày
  const scoredAlbums = allAlbums
    .map((al) => ({
      album: al,
      score: calculateMatchScore(eventTitle, evDateNorm, al),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scoredAlbums.length === 0) {
    return { matchedAlbum: null, confidence: 'none', score: 0, candidates: [] };
  }

  const top = scoredAlbums[0];
  const candidates = scoredAlbums.slice(0, 5).map((s) => s.album);

  let confidence: 'exact' | 'high' | 'medium' | 'none' = 'none';
  if (top.score >= 80) confidence = 'exact';
  else if (top.score >= 60) confidence = 'high';
  else if (top.score >= 45) confidence = 'medium';

  return {
    matchedAlbum: top.score >= 45 ? top.album : null,
    confidence,
    score: top.score,
    candidates,
  };
}

/**
 * Tạo bản đồ (Map) khớp nối cho toàn bộ danh sách sự kiện trong tuần / tháng
 */
export function buildPhotoMatchMap(
  events: { id: string; title: string; date: string }[],
  allAlbums: ICCPhotoAlbum[],
  manualPins: Record<string, string> = {} // eventId -> photo_link
): Map<string, { album: ICCPhotoAlbum | null; isManual: boolean; candidates: ICCPhotoAlbum[] }> {
  const map = new Map<string, { album: ICCPhotoAlbum | null; isManual: boolean; candidates: ICCPhotoAlbum[] }>();

  // Tạo index tra cứu nhanh album theo photo_link
  const albumByLink = new Map<string, ICCPhotoAlbum>();
  allAlbums.forEach((a) => {
    if (a.photo_link) albumByLink.set(a.photo_link, a);
  });

  events.forEach((ev) => {
    // 1. Kiểm tra nếu người dùng đã ghim thủ công
    if (manualPins[ev.id]) {
      const pinnedLink = manualPins[ev.id];
      const pinnedAlbum = albumByLink.get(pinnedLink) || {
        id: 'pinned-' + ev.id,
        title: ev.title,
        date: ev.date,
        display_date: ev.date.split('-').reverse().join('/'),
        category: 'Đã ghim thủ công',
        photo_link: pinnedLink,
        web_link: '',
      };
      map.set(ev.id, { album: pinnedAlbum, isManual: true, candidates: [] });
      return;
    }

    // 2. Chạy thuật toán khớp nối tự động
    const match = findMatchingAlbum(ev.title, ev.date, allAlbums);
    map.set(ev.id, {
      album: match.matchedAlbum,
      isManual: false,
      candidates: match.candidates,
    });
  });

  return map;
}
