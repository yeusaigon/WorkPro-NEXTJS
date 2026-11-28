import { NextRequest, NextResponse } from 'next/server';
import {
  DEFAULT_GID,
  SHEET_ID,
  parseScheduleCSV,
  type DutyItem,
  type ScheduleEvent,
  type ScheduleMeta,
} from '@/lib/schedule-parser';

export type { DutyItem, ScheduleEvent, ScheduleMeta };

let memoryCache: {
  key: string;
  timestamp: number;
  data: {
    meta: ScheduleMeta;
    events: ScheduleEvent[];
    duties: DutyItem[];
    people: string[];
  };
} | null = null;

const CACHE_TTL_MS = 5 * 60 * 1000;

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const gid = searchParams.get('gid') || DEFAULT_GID;
    const force = searchParams.get('force') === 'true';

    const cacheKey = `sched_${gid}`;
    const now = Date.now();

    if (!force && memoryCache && memoryCache.key === cacheKey && now - memoryCache.timestamp < CACHE_TTL_MS) {
      return NextResponse.json({
        success: true,
        cached: true,
        ...memoryCache.data,
      });
    }

    const csvUrl = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${gid}`;
    const res = await fetch(csvUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 WorkPro-ICC',
      },
      next: { revalidate: 300 },
    });

    if (!res.ok) {
      throw new Error(`Google Sheet returned HTTP ${res.status}`);
    }

    const csvText = await res.text();
    const parsed = parseScheduleCSV(csvText, gid);

    memoryCache = {
      key: cacheKey,
      timestamp: now,
      data: parsed,
    };

    return NextResponse.json({
      success: true,
      cached: false,
      ...parsed,
    });
  } catch (error: any) {
    console.error('[API /api/icc-schedule] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Không thể lấy dữ liệu lịch từ Google Sheet.',
      },
      { status: 500 }
    );
  }
}
