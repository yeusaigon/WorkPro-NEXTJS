import type { ICCPhotoAlbum } from "./photo-matcher";
import {
  ICC_WEEKS_CATALOG,
  SHEET_ID,
  findWeekByDate,
  parseScheduleCSV,
  type SheetWeekInfo,
} from "./schedule-parser";

/**
 * Live Data Fetcher for Trạm Truyền thông ICC
 * Synchronizes photo albums (icc.iuh.edu.vn/web/data/hinhanh/), photography calendar
 * (Google Sheet), and JSON datasets in real time with bundled static fallback.
 */

const GITHUB_RAW_BASE =
  "https://raw.githubusercontent.com/yeusaigon/WorkPro-NEXTJS/main/public/data";

const ICC_WP_PHOTO_API =
  "https://icc.iuh.edu.vn/web/wp-json/wp/v2/posts?categories=68&per_page=10&_embed=wp:featuredmedia";

const MEMORY_TTL_MS = 180_000;

interface CacheEntry {
  data: unknown;
  fetchedAt: number;
}

const memoryCache = new Map<string, CacheEntry>();

export interface PublicTodayPhotoEvent {
  id: string;
  title: string;
  timeLabel: string;
  location: string;
}

export interface TodayPhotographyResult {
  dateIso: string;
  weekName: string;
  events: PublicTodayPhotoEvent[];
  syncedAt: string;
  isLive: boolean;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs: number,
  noStore = false
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      cache: noStore ? "no-store" : "default",
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data.length === 0) return null;
    return data as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveJsonData<T>(
  fileName: string,
  options: { forceRefresh?: boolean } = {}
): Promise<T[]> {
  const { forceRefresh = false } = options;
  const cleanName = fileName.replace(/^\/+/, "");

  if (!forceRefresh) {
    const cached = memoryCache.get(cleanName);
    if (cached && Date.now() - cached.fetchedAt < MEMORY_TTL_MS) {
      return cached.data as T[];
    }
  }

  const cacheBuster = `?_t=${Date.now()}`;
  const localUrl = `/data/${cleanName}${cacheBuster}`;
  const liveUrl = `${GITHUB_RAW_BASE}/${cleanName}${cacheBuster}`;

  // Khi yêu cầu làm mới trực tiếp (forceRefresh), ưu tiên GitHub Raw mới nhất trước rồi mới fallback static local
  if (forceRefresh) {
    const liveData = await fetchJsonWithTimeout<T[]>(liveUrl, 4500, true);
    if (Array.isArray(liveData) && liveData.length > 0) {
      memoryCache.set(cleanName, { data: liveData, fetchedAt: Date.now() });
      return liveData;
    }
    const localData = await fetchJsonWithTimeout<T[]>(localUrl, 3000, true);
    if (Array.isArray(localData) && localData.length > 0) {
      memoryCache.set(cleanName, { data: localData, fetchedAt: Date.now() });
      return localData;
    }
    return [];
  }

  // Nạp tức thì từ tệp nội bộ cho lần render đầu tiên
  const localData = await fetchJsonWithTimeout<T[]>(localUrl, 3000, false);
  if (Array.isArray(localData) && localData.length > 0) {
    memoryCache.set(cleanName, { data: localData, fetchedAt: Date.now() });
    return localData;
  }

  const liveData = await fetchJsonWithTimeout<T[]>(liveUrl, 3500, true);
  if (Array.isArray(liveData) && liveData.length > 0) {
    memoryCache.set(cleanName, { data: liveData, fetchedAt: Date.now() });
    return liveData;
  }

  return [];
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#8211;/g, "–")
    .replace(/&#8217;/g, "'");
}

function extractFallbackPostTitle(contentHtml: string, postId: number): string {
  const dataTitleMatch = contentHtml.match(/data-title=["']([^"']+)["']/i);
  if (dataTitleMatch?.[1]) {
    return decodeHtmlEntities(dataTitleMatch[1]).trim();
  }
  const plain = decodeHtmlEntities(
    contentHtml
      .replace(/<[^>]+>/g, " ")
      .replace(/LINK\s+TẠI[\s\S]*$/i, "")
      .replace(/\s+/g, " ")
      .trim()
  );
  if (plain) return plain;
  return `Album sự kiện ICC #${postId}`;
}

function detectPhotoCategory(title: string): string {
  const t = title.toLowerCase();
  if (["tốt nghiệp", "khai giảng", "bế giảng", "trao bằng"].some((k) => t.includes(k))) {
    return "Lễ Khai giảng & Tốt nghiệp";
  }
  if (["hội nghị", "doanh nghiệp", "kết nối", "tọa đàm"].some((k) => t.includes(k))) {
    return "Hội nghị & Kết nối Doanh nghiệp";
  }
  if (["hội thảo", "khoa học", "chuyển đổi số", "công nghệ"].some((k) => t.includes(k))) {
    return "Hội thảo & Khoa học Công nghệ";
  }
  if (["đảng", "chi bộ", "công đoàn", "viên chức", "lao động", "đại hội"].some((k) => t.includes(k))) {
    return "Đảng bộ & Công đoàn";
  }
  if (["đoàn", "hội", "sinh viên", "mùa hè xanh", "tình nguyện", "giải"].some((k) => t.includes(k))) {
    return "Đoàn - Hội & Sinh viên";
  }
  if (["khoa ", "viện ", "trung tâm "].some((k) => t.includes(k))) {
    return "Hoạt động Khoa / Viện";
  }
  return "Sự kiện & Hoạt động chung";
}

interface WpPhotoPost {
  id: number;
  date?: string;
  link?: string;
  title?: { rendered?: string };
  content?: { rendered?: string };
  _embedded?: {
    "wp:featuredmedia"?: Array<{ source_url?: string }>;
  };
}

/**
 * Fetch ICC Photo Albums combining bundled/cached JSON with real-time
 * WordPress REST API from https://icc.iuh.edu.vn/web/data/hinhanh/
 */
export async function fetchLiveIccAlbums(options: { forceRefresh?: boolean } = {}): Promise<{
  albums: ICCPhotoAlbum[];
  totalCount: number;
  syncedLive: boolean;
}> {
  const baseAlbumsPromise = fetchLiveJsonData<ICCPhotoAlbum>("icc_photos.json", options);

  const wpPromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const liveApiUrl = `${ICC_WP_PHOTO_API}&_t=${Date.now()}`;
      const res = await fetch(liveApiUrl, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) return null;
      const totalHeader = res.headers.get("X-WP-Total");
      const wpTotal = totalHeader ? parseInt(totalHeader, 10) : 0;
      const posts = (await res.json()) as WpPhotoPost[];
      if (!Array.isArray(posts)) return null;

      const parsed: ICCPhotoAlbum[] = [];
      for (const p of posts) {
        const renderedTitle = decodeHtmlEntities(
          (p.title?.rendered || "").replace(/<.*?>/g, "")
        ).trim();
        const content = p.content?.rendered || "";
        const rawTitle = renderedTitle || extractFallbackPostTitle(content, p.id);

        const photoMatch =
          content.match(/href=["'](https:\/\/photos\.app\.goo\.gl\/[a-zA-Z0-9_-]+)["']/i) ||
          content.match(/https?:\/\/photos\.app\.goo\.gl\/[a-zA-Z0-9_-]+/);
        const photoLink = photoMatch ? photoMatch[1] || photoMatch[0] : "";
        if (!photoLink) continue;

        let date = "";
        let displayDate = "";
        const dateMatch = rawTitle.match(/\[(\d{1,2})[-/](\d{1,2})[-/](\d{4})\]/);
        if (dateMatch) {
          const d = dateMatch[1].padStart(2, "0");
          const m = dateMatch[2].padStart(2, "0");
          const y = dateMatch[3];
          date = `${y}-${m}-${d}`;
          displayDate = `${d}/${m}/${y}`;
        } else if (p.date) {
          const pDate = p.date.slice(0, 10);
          date = pDate;
          const [y, m, d] = pDate.split("-");
          displayDate = `${d}/${m}/${y}`;
        }

        const cleanTitle =
          rawTitle.replace(/^\s*\[\d{1,2}[-/]\d{1,2}[-/]\d{4}\]\s*/, "").trim() || rawTitle;

        const thumbnail = p._embedded?.["wp:featuredmedia"]?.[0]?.source_url || "";

        parsed.push({
          id: p.id,
          title: cleanTitle,
          raw_title: rawTitle,
          date,
          display_date: displayDate,
          category: detectPhotoCategory(cleanTitle),
          photo_link: photoLink,
          web_link: p.link || "",
          thumbnail,
        });
      }

      return { wpTotal, parsed };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  })();

  const [baseAlbums, wpResult] = await Promise.all([baseAlbumsPromise, wpPromise]);

  if (!wpResult || wpResult.parsed.length === 0) {
    return {
      albums: baseAlbums,
      totalCount: baseAlbums.length,
      syncedLive: false,
    };
  }

  const baseById = new Map<string, ICCPhotoAlbum>();
  const baseByLink = new Map<string, ICCPhotoAlbum>();
  baseAlbums.forEach((a) => {
    if (a.id !== undefined && a.id !== null) baseById.set(String(a.id), a);
    if (a.photo_link) baseByLink.set(a.photo_link, a);
  });

  const liveIds = new Set<string>();
  const liveLinks = new Set<string>();
  const mergedHead: ICCPhotoAlbum[] = wpResult.parsed.map((live) => {
    const idKey = String(live.id);
    liveIds.add(idKey);
    if (live.photo_link) liveLinks.add(live.photo_link);
    const existing = baseById.get(idKey) || baseByLink.get(live.photo_link);
    return {
      ...live,
      photo_count: existing?.photo_count || 0,
      cover_image: existing?.cover_image || live.thumbnail || "",
      thumbnail: live.thumbnail || existing?.thumbnail || "",
    };
  });

  const remaining = baseAlbums.filter(
    (a) => !liveIds.has(String(a.id)) && (!a.photo_link || !liveLinks.has(a.photo_link))
  );
  const merged = [...mergedHead, ...remaining];

  return {
    albums: merged,
    totalCount: Math.max(wpResult.wpTotal || 0, merged.length),
    syncedLive: true,
  };
}

export async function fetchLiveSheetWeeks(
  options: { forceRefresh?: boolean } = {}
): Promise<SheetWeekInfo[]> {
  const weeks = await fetchLiveJsonData<SheetWeekInfo>("sheet_weeks.json", options);
  if (Array.isArray(weeks) && weeks.length > 0) {
    return weeks;
  }
  return ICC_WEEKS_CATALOG;
}

function getVietnamTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function getVietnamNowDate(): Date {
  const iso = getVietnamTodayIso();
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

/**
 * Fetch exact photography & work-schedule events for TODAY (Vietnam time) from Google Sheet
 * Exposes ONLY public fields (title, exact timeLabel, location) without staff assignments.
 */
export async function fetchTodayPhotographyEvents(
  options: { forceRefresh?: boolean } = {}
): Promise<TodayPhotographyResult> {
  const todayIso = getVietnamTodayIso();
  const weeks = await fetchLiveSheetWeeks({ forceRefresh: options.forceRefresh ?? true });
  const currentWeek = findWeekByDate(getVietnamNowDate(), weeks);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const csvUrl = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&gid=${encodeURIComponent(
      currentWeek.gid
    )}&_t=${Date.now()}`;
    const res = await fetch(csvUrl, {
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      return {
        dateIso: todayIso,
        weekName: currentWeek.name,
        events: [],
        syncedAt: new Date().toLocaleTimeString("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
          hour: "2-digit",
          minute: "2-digit",
        }),
        isLive: false,
      };
    }

    const csvText = await res.text();
    const parsed = parseScheduleCSV(csvText, currentWeek.gid);
    const todayEvents: PublicTodayPhotoEvent[] = parsed.events
      .filter((ev) => ev.date === todayIso && ev.title.trim().length > 0)
      .sort((a, b) => (a.start || "99:99").localeCompare(b.start || "99:99"))
      .map((ev) => ({
        id: ev.id,
        title: ev.title.replace(/\s+/g, " ").trim(),
        timeLabel: ev.start ? ev.start : "Trong ngày",
        location: ev.location || "Khuôn viên IUH",
      }));

    return {
      dateIso: todayIso,
      weekName: currentWeek.name,
      events: todayEvents,
      syncedAt: new Date().toLocaleTimeString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
      }),
      isLive: true,
    };
  } catch {
    return {
      dateIso: todayIso,
      weekName: currentWeek.name,
      events: [],
      syncedAt: new Date().toLocaleTimeString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
      }),
      isLive: false,
    };
  } finally {
    clearTimeout(timer);
  }
}
