import { sanitizePublicHttpUrl } from "./event-booking-constants";
import type { ICCPhotoAlbum } from "./photo-matcher";
import {
  ICC_WEEKS_CATALOG,
  SHEET_ID,
  findWeekByDate,
  parseScheduleCSV,
  type SheetWeekInfo,
} from "./schedule-parser";
import { getSitePortalConfig } from "./site-config-service";

/**
 * Live Data Fetcher for Đăng ký Sự kiện & Truyền thông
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

  const portalCfg = await getSitePortalConfig().catch(() => null);
  const githubRawBase = portalCfg?.dataSources?.githubRawBaseUrl || GITHUB_RAW_BASE;

  const localUrl = forceRefresh ? `/data/${cleanName}?_t=${Date.now()}` : `/data/${cleanName}`;
  const liveUrl = `${githubRawBase}/${cleanName}?_t=${Date.now()}`;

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

export interface LatestPhotoSnapshot {
  totalCount: number;
  items: ICCPhotoAlbum[];
}

export async function fetchLatestPhotoSnapshot(
  options: { forceRefresh?: boolean } = {}
): Promise<LatestPhotoSnapshot> {
  const { forceRefresh = false } = options;
  const cacheKey = "icc_photos_latest.json";

  if (!forceRefresh) {
    const cached = memoryCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < MEMORY_TTL_MS) {
      return cached.data as LatestPhotoSnapshot;
    }
  }

  const portalCfg = await getSitePortalConfig().catch(() => null);
  const githubRawBase = portalCfg?.dataSources?.githubRawBaseUrl || GITHUB_RAW_BASE;
  const localUrl = forceRefresh ? `/data/${cacheKey}?_t=${Date.now()}` : `/data/${cacheKey}`;
  const liveUrl = `${githubRawBase}/${cacheKey}?_t=${Date.now()}`;

  const primary = forceRefresh
    ? await fetchJsonWithTimeout<LatestPhotoSnapshot>(liveUrl, 4000, true)
    : await fetchJsonWithTimeout<LatestPhotoSnapshot>(localUrl, 3000, false);

  if (primary && Array.isArray(primary.items) && primary.items.length > 0) {
    memoryCache.set(cacheKey, { data: primary, fetchedAt: Date.now() });
    return primary;
  }

  const secondary = forceRefresh
    ? await fetchJsonWithTimeout<LatestPhotoSnapshot>(localUrl, 3000, true)
    : await fetchJsonWithTimeout<LatestPhotoSnapshot>(liveUrl, 3500, true);

  if (secondary && Array.isArray(secondary.items) && secondary.items.length > 0) {
    memoryCache.set(cacheKey, { data: secondary, fetchedAt: Date.now() });
    return secondary;
  }

  // Fallback về icc_photos.json đầy đủ chỉ khi icc_photos_latest.json chưa được tạo
  const full = await fetchLiveJsonData<ICCPhotoAlbum>("icc_photos.json", options);
  return { totalCount: full.length, items: full.slice(0, 15) };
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
export async function fetchLiveIccAlbums(
  options: { forceRefresh?: boolean; latestOnly?: boolean } = {}
): Promise<{
  albums: ICCPhotoAlbum[];
  totalCount: number;
  syncedLive: boolean;
}> {
  const baseSnapshotPromise = options.latestOnly
    ? fetchLatestPhotoSnapshot(options).then((snap) => ({
        albums: snap.items,
        baseTotalCount: snap.totalCount,
      }))
    : fetchLiveJsonData<ICCPhotoAlbum>("icc_photos.json", options).then((list) => ({
        albums: list,
        baseTotalCount: list.length,
      }));

  const wpPromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const portalCfg = await getSitePortalConfig().catch(() => null);
      const wpBaseUrl = portalCfg?.dataSources?.wpPhotoApiUrl || ICC_WP_PHOTO_API;
      const sep = wpBaseUrl.includes("?") ? "&" : "?";
      const liveApiUrl = `${wpBaseUrl}${sep}_t=${Date.now()}`;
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

        const rawThumbnail = p._embedded?.["wp:featuredmedia"]?.[0]?.source_url || "";
        const thumbnail = rawThumbnail ? sanitizePublicHttpUrl(rawThumbnail) : "";

        parsed.push({
          id: p.id,
          title: cleanTitle,
          raw_title: rawTitle,
          date,
          display_date: displayDate,
          category: detectPhotoCategory(cleanTitle),
          photo_link: photoLink,
          web_link: sanitizePublicHttpUrl(p.link || ""),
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

  const [baseSnapshot, wpResult] = await Promise.all([baseSnapshotPromise, wpPromise]);
  const { albums: baseAlbums, baseTotalCount } = baseSnapshot;

  if (!wpResult || wpResult.parsed.length === 0) {
    return {
      albums: baseAlbums,
      totalCount: baseTotalCount,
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
    totalCount: Math.max(wpResult.wpTotal || 0, baseTotalCount, merged.length),
    syncedLive: true,
  };
}

export async function fetchLiveSheetWeeks(
  options: { forceRefresh?: boolean } = {}
): Promise<SheetWeekInfo[]> {
  const [weeks, portalCfg] = await Promise.all([
    fetchLiveJsonData<SheetWeekInfo>("sheet_weeks.json", options),
    getSitePortalConfig(options.forceRefresh).catch(() => null),
  ]);
  const extraWeeks = portalCfg?.dataSources?.extraSheetWeeks || [];
  const baseWeeks = Array.isArray(weeks) && weeks.length > 0 ? weeks : ICC_WEEKS_CATALOG;
  if (extraWeeks.length === 0) return baseWeeks;
  const seen = new Set(extraWeeks.map((w) => w.gid));
  return [...extraWeeks, ...baseWeeks.filter((w) => !seen.has(w.gid))];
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
  const [weeks, portalCfg] = await Promise.all([
    fetchLiveSheetWeeks({ forceRefresh: options.forceRefresh ?? false }),
    getSitePortalConfig(options.forceRefresh ?? false).catch(() => null),
  ]);
  const activeSheetId = portalCfg?.dataSources?.scheduleSheetId || SHEET_ID;
  const currentWeek = findWeekByDate(getVietnamNowDate(), weeks);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const csvUrl = `https://docs.google.com/spreadsheets/d/${activeSheetId}/gviz/tq?tqx=out:csv&gid=${encodeURIComponent(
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
      .map((ev) => {
        let timeLabel = "Trong ngày";
        if (ev.start) {
          timeLabel =
            ev.hasExplicitEnd && ev.end ? `${ev.start}–${ev.end}` : ev.start;
        } else if (ev.rawTimeText) {
          const t = ev.rawTimeText.trim();
          if (t && t.length <= 16) timeLabel = t;
        }
        return {
          id: ev.id,
          title: ev.title.replace(/\s+/g, " ").trim(),
          timeLabel,
          location: ev.location || "Khuôn viên IUH",
        };
      });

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

export interface IuhFlashNewsItem {
  id: string;
  title: string;
  date: string;
  displayDate: string;
  link: string;
  typeLabel: string;
}

interface RawIuhNewsRecord {
  id?: string;
  title?: string;
  date?: string;
  display_date?: string;
  link?: string;
  type_label?: string;
}

export const DEFAULT_IUH_FLASH_NEWS: IuhFlashNewsItem[] = [
  {
    id: "iuh-20261202-001",
    title: "Tốt nghiệp IUH: Sau tấm bằng là những năm tháng không bỏ cuộc",
    date: "2026-12-02",
    displayDate: "02/12/2026",
    link: "https://iuh.edu.vn/vi/tin-tuc/tot-nghiep-iuh-sau-tam-bang-la-nhung-nam-thang-khong-bo-cuoc-2318.html",
    typeLabel: "Tin tức",
  },
  {
    id: "iuh-20261202-002",
    title:
      "Nam sinh tốt nghiệp sớm một học kỳ, trở thành thủ khoa và giành học bổng tiến sĩ tại Hàn Quốc",
    date: "2026-12-02",
    displayDate: "02/12/2026",
    link: "https://iuh.edu.vn/vi/tin-tuc/nam-sinh-tot-nghiep-som-mot-hoc-ky-tro-thanh-thu-khoa-va-gianh-hoc-bong-tien-si-tai-han-quoc-2317.html",
    typeLabel: "Tin tức",
  },
  {
    id: "iuh-20261201-001",
    title:
      "Thông báo v/v điều chỉnh mức đóng BHYT đối với sinh viên theo học tại Phân hiệu Quảng Ngãi",
    date: "2026-12-01",
    displayDate: "01/12/2026",
    link: "https://iuh.edu.vn/vi/thong-bao/thong-bao-ve-viec-dieu-chinh-muc-dong-bhyt-doi-voi-sinh-vien-theo-hoc-tai-phan-hieu-quang-ngai-2316.html",
    typeLabel: "Thông báo",
  },
];

function extractIuhArticleNumber(link: string): number {
  const m = link.match(/-(\d+)\.html(?:$|[?#])/);
  return m ? parseInt(m[1], 10) : 0;
}

export async function fetchLiveIuhFlashNews(
  options: { forceRefresh?: boolean; limit?: number } = {}
): Promise<IuhFlashNewsItem[]> {
  const { forceRefresh = false, limit = 6 } = options;
  const portalCfg = await getSitePortalConfig(forceRefresh).catch(() => null);
  const githubRawBase = portalCfg?.dataSources?.githubRawBaseUrl || GITHUB_RAW_BASE;
  const localUrl = forceRefresh ? `/data/iuh_news.json?_t=${Date.now()}` : `/data/iuh_news.json`;
  const remoteUrl = `${githubRawBase}/iuh_news.json?_t=${Date.now()}`;

  const [localList, remoteList] = await Promise.all([
    fetchJsonWithTimeout<RawIuhNewsRecord[]>(localUrl, 3000, forceRefresh),
    forceRefresh
      ? fetchJsonWithTimeout<RawIuhNewsRecord[]>(
          remoteUrl,
          4500,
          true
        )
      : Promise.resolve<RawIuhNewsRecord[] | null>(null),
  ]);

  const mergedRaw = [
    ...(Array.isArray(remoteList) ? remoteList : []),
    ...(Array.isArray(localList) ? localList : []),
  ];

  if (mergedRaw.length === 0) {
    return DEFAULT_IUH_FLASH_NEWS.slice(0, limit);
  }

  const seenLinks = new Set<string>();
  const normalized: IuhFlashNewsItem[] = [];

  for (const row of mergedRaw) {
    const title = decodeHtmlEntities(String(row.title || "").trim());
    const link = sanitizePublicHttpUrl(String(row.link || "").trim());
    if (!title || !link || seenLinks.has(link)) continue;
    seenLinks.add(link);

    const date = String(row.date || "").trim();
    const displayDate =
      String(row.display_date || "").trim() ||
      (date.length === 10
        ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`
        : "");

    normalized.push({
      id: String(row.id || link),
      title,
      date,
      displayDate,
      link,
      typeLabel: String(row.type_label || "Tin tức"),
    });
  }

  normalized.sort((a, b) => {
    const dateDiff = b.date.localeCompare(a.date);
    if (dateDiff !== 0) return dateDiff;
    return extractIuhArticleNumber(b.link) - extractIuhArticleNumber(a.link);
  });

  return normalized.length > 0
    ? normalized.slice(0, limit)
    : DEFAULT_IUH_FLASH_NEWS.slice(0, limit);
}
