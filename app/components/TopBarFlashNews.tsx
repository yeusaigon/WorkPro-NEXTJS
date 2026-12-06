'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_IUH_FLASH_NEWS,
  fetchLiveIuhFlashNews,
  type IuhFlashNewsItem,
} from '@/lib/live-data-fetcher';
import {
  DEFAULT_SITE_PORTAL_CONFIG,
  subscribeSitePortalConfig,
  type SitePortalConfig,
} from '@/lib/site-config-service';

const FLASH_SYNC_MS = 180_000;

interface TopBarFlashNewsProps {
  accountName?: string | null;
  accountEmail?: string | null;
  isSuperAdmin?: boolean;
}

export default function TopBarFlashNews({
  accountName,
  accountEmail,
  isSuperAdmin = false,
}: TopBarFlashNewsProps) {
  const [portalConfig, setPortalConfig] = useState<SitePortalConfig>(DEFAULT_SITE_PORTAL_CONFIG);
  const [items, setItems] = useState<IuhFlashNewsItem[]>(DEFAULT_IUH_FLASH_NEWS);
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    return subscribeSitePortalConfig(setPortalConfig);
  }, []);

  const flashEnabled = portalConfig.general.flashNewsEnabled;
  const flashLimit = portalConfig.general.flashNewsLimit || 6;
  const flashRotateMs = portalConfig.general.flashNewsRotateMs || 6500;

  const syncFlashNews = useCallback(
    (forceRefresh = false) => {
      if (!flashEnabled) return;
      fetchLiveIuhFlashNews({ forceRefresh, limit: flashLimit })
        .then((fetched) => {
          if (fetched.length > 0) {
            setItems(fetched);
          }
        })
        .catch(() => undefined);
    },
    [flashEnabled, flashLimit]
  );

  useEffect(() => {
    if (!flashEnabled) return;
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
  }, [flashEnabled, syncFlashNews]);

  const safeIdx = items.length > 0 ? activeIdx % items.length : 0;

  useEffect(() => {
    if (!flashEnabled || paused || items.length <= 1) return;
    const rotateTimer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % items.length);
    }, flashRotateMs);
    return () => clearInterval(rotateTimer);
  }, [flashEnabled, paused, items.length, flashRotateMs]);

  const current = items[safeIdx] || DEFAULT_IUH_FLASH_NEWS[0];

  if (!flashEnabled && !accountName) {
    return null;
  }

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
          {flashEnabled && (
            <>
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
            </>
          )}
        </div>

        {accountName && (
          <div className="iuh-topbar-user-group">
            <Link
              href="/admin/dashboard/"
              className="iuh-topbar-user"
              title={
                accountEmail
                  ? `Đã đăng nhập: ${accountEmail} · Bấm để vào hệ thống`
                  : 'Vào bảng điều khiển nội bộ'
              }
            >
              Chào, {accountName}
            </Link>
            {isSuperAdmin && (
              <>
                <span className="iuh-topbar-user-sep" aria-hidden="true">|</span>
                <Link
                  href="/system-admin/"
                  className="iuh-topbar-superadmin"
                  title="Mở phân hệ Quản trị Hệ thống cấp cao"
                >
                  Quản trị hệ thống
                </Link>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
