import type { ICCPhotoAlbum } from "./photo-matcher";
import { ICC_WEEKS_CATALOG, type SheetWeekInfo } from "./schedule-parser";

/**
 * Live JSON Data Fetcher for ICC WorkPro
 * Automatically pulls the latest crawled datasets from GitHub Raw CDN
 * (updated automatically every 6 hours by GitHub Actions) with transparent
 * fallback to bundled local static files in /public/data/.
 */

const GITHUB_RAW_BASE =
  "https://raw.githubusercontent.com/yeusaigon/WorkPro-NEXTJS/main/public/data";

const ICC_WP_PHOTO_API =
  "https://icc.iuh.edu.vn/web/wp-json/wp/v2/posts?categories=68&per_page=15&_embed=1";

const MEMORY_TTL_MS = 180_000; // 3 minutes client-side cache

interface CacheEntry {
  data: unknown;
  fetchedAt: number;
}

const memoryCache = new Map<string, CacheEntry>();

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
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

/**
 * Fetch a dataset (e.g. "iuh_news.json" or "icc_photos.json") from GitHub Raw first
 * so both localhost and live static deployments always display the latest data
 * without requiring manual git pull or rebuilds.
 */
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

  const cacheBuster = forceRefresh ? `?_t=${Date.now()}` : "";
  const localUrl = `/data/${cleanName}${cacheBuster}`;
  const liveUrl = `${GITHUB_RAW_BASE}/${cleanName}${cacheBuster}`;

  // Nạp tức thì dữ liệu đóng gói nội bộ trước để tránh màn hình chờ khi CDN chậm/ngoại tuyến
  const localData = await fetchJsonWithTimeout<T[]>(localUrl, 2500);
  if (Array.isArray(localData) && localData.length > 0) {
    memoryCache.set(cleanName, { data: localData, fetchedAt: Date.now() });
    if (!forceRefresh) {
      return localData;
    }
  }

  const liveData = await fetchJsonWithTimeout<T[]>(liveUrl, 2500);
  if (Array.isArray(liveData) && liveData.length > 0) {
    memoryCache.set(cleanName, { data: liveData, fetchedAt: Date.now() });
    return liveData;
  }

  return Array.isArray(localData) ? localData : [];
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
    return "Đảng bộ, Đoàn - Hội & Sinh viên";
  }
  if (["khoa ", "viện ", "trung tâm "].some((k) => t.includes(k))) {
    return "Hoạt động Khoa / Viện";
  }
  return "Sự kiện & Hoạt động chung";
}

/**
 * Fetch ICC Photo Albums combining icc_photos.json (GitHub Raw / local) with
 * real-time WordPress REST API from https://icc.iuh.edu.vn/web/data/hinhanh/
 */
export async function fetchLiveIccAlbums(options: { forceRefresh?: boolean } = {}): Promise<{
  albums: ICCPhotoAlbum[];
  totalCount: number;
  syncedLive: boolean;
}> {
  const baseAlbumsPromise = fetchLiveJsonData<ICCPhotoAlbum>("icc_photos.json", options);

  const wpPromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    try {
      const res = await fetch(ICC_WP_PHOTO_API, { signal: controller.signal });
      if (!res.ok) return null;
      const totalHeader = res.headers.get("X-WP-Total");
      const wpTotal = totalHeader ? parseInt(totalHeader, 10) : 0;
      const posts = await res.json();
      if (!Array.isArray(posts)) return null;

      const parsed: ICCPhotoAlbum[] = [];
      for (const p of posts) {
        const rawTitle = decodeHtmlEntities(
          (p.title?.rendered || "").replace(/<.*?>/g, "")
        ).trim();
        const content = p.content?.rendered || "";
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

        const thumbnail =
          p._embedded?.["wp:featuredmedia"]?.[0]?.source_url || "";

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

  // Merge: map existing metadata (photo_count, cover_image) into live WP posts
  const baseByLink = new Map<string, ICCPhotoAlbum>();
  baseAlbums.forEach((a) => {
    if (a.photo_link) baseByLink.set(a.photo_link, a);
  });

  const liveLinks = new Set<string>();
  const mergedHead: ICCPhotoAlbum[] = wpResult.parsed.map((live) => {
    liveLinks.add(live.photo_link);
    const existing = baseByLink.get(live.photo_link);
    return {
      ...live,
      photo_count: existing?.photo_count || 0,
      cover_image: existing?.cover_image || live.thumbnail || "",
      thumbnail: live.thumbnail || existing?.thumbnail || "",
    };
  });

  const remaining = baseAlbums.filter((a) => !liveLinks.has(a.photo_link));
  const merged = [...mergedHead, ...remaining];

  return {
    albums: merged,
    totalCount: Math.max(wpResult.wpTotal || 0, merged.length),
    syncedLive: true,
  };
}

/**
 * Fetch the live Google Sheet weeks catalog (auto-synced by GitHub Actions)
 * with seamless fallback to the static ICC_WEEKS_CATALOG.
 */
export async function fetchLiveSheetWeeks(
  options: { forceRefresh?: boolean } = {}
): Promise<SheetWeekInfo[]> {
  const weeks = await fetchLiveJsonData<SheetWeekInfo>("sheet_weeks.json", options);
  if (Array.isArray(weeks) && weeks.length > 0) {
    return weeks;
  }
  return ICC_WEEKS_CATALOG;
}
