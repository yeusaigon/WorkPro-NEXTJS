'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_IUH_FLASH_NEWS,
  fetchLiveIuhFlashNews,
  type IuhFlashNewsItem,
} from '@/lib/live-data-fetcher';

const FLASH_ROTATE_MS = 6500;
const FLASH_SYNC_MS = 180_000;

export default function TopBarFlashNews() {
  const [items, setItems] = useState<IuhFlashNewsItem[]>(DEFAULT_IUH_FLASH_NEWS);
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const syncFlashNews = useCallback((forceRefresh = false) => {
    fetchLiveIuhFlashNews({ forceRefresh, limit: 6 })
      .then((fetched) => {
        if (fetched.length > 0) {
          setItems(fetched);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    // Nạp ngay dữ liệu cục bộ rồi đồng bộ trực tiếp bản mới nhất
    syncFlashNews(false);
    syncFlashNews(true);

    const syncTimer = setInterval(() => {
      syncFlashNews(true);
    }, FLASH_SYNC_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncFlashNews(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(syncTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [syncFlashNews]);

  const safeIdx = items.length > 0 ? activeIdx % items.length : 0;

  useEffect(() => {
    if (paused || items.length <= 1) return;
    const rotateTimer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % items.length);
    }, FLASH_ROTATE_MS);
    return () => clearInterval(rotateTimer);
  }, [paused, items.length]);

  const current = items[safeIdx] || DEFAULT_IUH_FLASH_NEWS[0];

  return (
    <div
      className="iuh-topbar"
      role="region"
      aria-label="Tin tức mới nhất từ IUH"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="iuh-topbar-inner">
        <div className="iuh-topbar-news">
          <a
            key={current.link}
            href={current.link}
            target="_blank"
            rel="noopener noreferrer"
            className="iuh-topbar-headline"
            title={`${current.title}${current.displayDate ? ` (${current.displayDate})` : ''}`}
          >
            {current.title}
          </a>

          {current.displayDate && (
            <span className="iuh-topbar-date">({current.displayDate.slice(0, 5)})</span>
          )}
        </div>

        {items.length > 1 && (
          <div className="iuh-topbar-dots" role="tablist" aria-label="Chọn tin nổi bật IUH">
            {items.map((item, idx) => (
              <button
                key={item.link}
                type="button"
                role="tab"
                aria-selected={idx === safeIdx}
                aria-label={`Tin ${idx + 1}: ${item.title}`}
                className={`iuh-topbar-dot-btn ${idx === safeIdx ? 'is-active' : ''}`}
                onClick={() => setActiveIdx(idx)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
