/**
 * Cache lịch Google Sheet phía trình duyệt.
 * Dùng được với `output: 'export'` vì không phụ thuộc vào API route hay server runtime.
 */

import type { DutyItem, ScheduleEvent, ScheduleMeta } from '@/lib/schedule-parser';

export interface CachedScheduleData {
  meta: ScheduleMeta;
  events: ScheduleEvent[];
  duties: DutyItem[];
  people: string[];
}

interface CacheEntry {
  data: CachedScheduleData;
  cachedAt: number;
}

export interface ScheduleCacheHit {
  data: CachedScheduleData;
  cachedAt: number;
  fresh: boolean;
}

export const SCHEDULE_CACHE_TTL_MS = 5 * 60 * 1000;

const STORAGE_PREFIX = 'icc_schedule_v1_';
const MAX_STORED_WEEKS = 12;
const memoryCache = new Map<string, CacheEntry>();

function storageKey(gid: string): string {
  return `${STORAGE_PREFIX}${gid}`;
}

function getGidFromKey(key: string): string {
  return key.slice(STORAGE_PREFIX.length);
}

export function readScheduleCache(gid: string): ScheduleCacheHit | null {
  let entry = memoryCache.get(gid);

  if (!entry && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(storageKey(gid));
      if (raw) {
        const parsed = JSON.parse(raw) as CacheEntry;
        if (parsed?.data && Array.isArray(parsed.data.events)) {
          entry = parsed;
          memoryCache.set(gid, parsed);
        }
      }
    } catch (error) {
      console.warn('Lỗi đọc cache lịch:', error);
    }
  }

  if (!entry) return null;

  return {
    data: entry.data,
    cachedAt: entry.cachedAt,
    fresh: Date.now() - entry.cachedAt < SCHEDULE_CACHE_TTL_MS,
  };
}

function pruneStorage(): void {
  if (typeof window === 'undefined') return;

  const keys: { key: string; cachedAt: number }[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (!key || !key.startsWith(STORAGE_PREFIX)) continue;
    try {
      const parsed = JSON.parse(window.localStorage.getItem(key) || '') as CacheEntry;
      keys.push({ key, cachedAt: parsed?.cachedAt || 0 });
    } catch {
      keys.push({ key, cachedAt: 0 });
    }
  }

  if (keys.length <= MAX_STORED_WEEKS) return;

  keys.sort((a, b) => a.cachedAt - b.cachedAt);
  keys.slice(0, keys.length - MAX_STORED_WEEKS).forEach(({ key }) => {
    window.localStorage.removeItem(key);
    memoryCache.delete(getGidFromKey(key));
  });
}

export function writeScheduleCache(gid: string, data: CachedScheduleData): void {
  const entry: CacheEntry = { data, cachedAt: Date.now() };
  memoryCache.set(gid, entry);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKey(gid), JSON.stringify(entry));
      pruneStorage();
    } catch (error) {
      console.warn('Lỗi ghi cache lịch:', error);
    }
  }
}

export function clearScheduleCache(gid?: string): void {
  if (gid) {
    memoryCache.delete(gid);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(storageKey(gid));
      } catch (error) {
        console.warn('Lỗi xóa cache lịch:', error);
      }
    }
    return;
  }

  memoryCache.clear();
  if (typeof window !== 'undefined') {
    try {
      const keys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
      }
      keys.forEach((key) => window.localStorage.removeItem(key));
    } catch (error) {
      console.warn('Lỗi xóa cache lịch:', error);
    }
  }
}
