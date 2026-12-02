/**
 * Live JSON Data Fetcher for ICC WorkPro
 * Automatically pulls the latest crawled datasets from GitHub Raw CDN
 * (updated automatically every 6 hours by GitHub Actions) with transparent
 * fallback to bundled local static files in /public/data/.
 */

const GITHUB_RAW_BASE =
  "https://raw.githubusercontent.com/yeusaigon/WorkPro-NEXTJS/main/public/data";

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
  const liveUrl = `${GITHUB_RAW_BASE}/${cleanName}${cacheBuster}`;
  const liveData = await fetchJsonWithTimeout<T[]>(liveUrl, 4500);

  if (Array.isArray(liveData) && liveData.length > 0) {
    memoryCache.set(cleanName, { data: liveData, fetchedAt: Date.now() });
    return liveData;
  }

  // Transparent fallback to local static file
  const localUrl = `/data/${cleanName}?_t=${Date.now()}`;
  const localData = await fetchJsonWithTimeout<T[]>(localUrl, 5000);
  if (Array.isArray(localData)) {
    memoryCache.set(cleanName, { data: localData, fetchedAt: Date.now() });
    return localData;
  }

  return [];
}
