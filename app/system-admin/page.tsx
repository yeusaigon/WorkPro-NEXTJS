'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ALLOWED_GOOGLE_ADMIN_EMAILS } from '@/lib/admin-auth-guard';
import { DEFAULT_EVENT_NOTIFICATION_CONFIG } from '@/lib/event-booking-constants';
import { fetchEventActivityLogs } from '@/lib/event-booking-service';
import type { EventActivityLog, EventNotificationConfig } from '@/lib/event-booking-types';
import { getEventNotificationConfig } from '@/lib/event-email-service';
import {
  DEFAULT_SITE_PORTAL_CONFIG,
  getSitePortalConfig,
  type SitePortalConfig,
} from '@/lib/site-config-service';
import { SYSTEM_MODULES } from './modules';
import { SystemModuleIcon } from './layout';

export default function SystemAdminOverviewPage() {
  const [config, setConfig] = useState<EventNotificationConfig>(DEFAULT_EVENT_NOTIFICATION_CONFIG);
  const [portalConfig, setPortalConfig] = useState<SitePortalConfig>(DEFAULT_SITE_PORTAL_CONFIG);
  const [logs, setLogs] = useState<EventActivityLog[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      getEventNotificationConfig(),
      getSitePortalConfig(false),
      fetchEventActivityLogs(10),
    ]).then(([cfgRes, siteRes, logsRes]) => {
      if (!active) return;
      if (cfgRes.status === 'fulfilled') setConfig(cfgRes.value);
      if (siteRes.status === 'fulfilled') setPortalConfig(siteRes.value);
      if (logsRes.status === 'fulfilled') setLogs(logsRes.value);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const quickLinks = SYSTEM_MODULES.filter((m) => m.id !== 'overview');
  const isEmailConfigured = Boolean(
    config.emailjsServiceId?.trim() &&
      config.emailjsTemplateStaffId?.trim() &&
      config.emailjsPublicKey?.trim()
  );

  const openPortalsCount = [
    portalConfig.eventPortal.registrationOpen,
    portalConfig.ledPortal.registrationOpen,
    portalConfig.photoPortal.registrationOpen,
  ].filter(Boolean).length;

  return (
    <div className="sa-wrap">
      <header className="sa-header">
        <div className="sa-title-group">
          <h1>Tổng quan Super Admin</h1>
        </div>
      </header>

      <section className="sa-kpi-grid" aria-label="Thông số hiện tại">
        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Quy chế 10 ngày</span>
          <span className="sa-kpi-value is-navy">
            {config.tenDayRuleMode === 'strict' ? 'Bắt buộc' : 'Cảnh báo mềm'}
          </span>
          <span className="sa-kpi-sub">
            Hotline: {config.hotlinePhone || 'Chưa thiết lập'}
          </span>
        </div>

        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Email thông báo</span>
          <span className="sa-kpi-value">
            {loaded
              ? !config.enabled
                ? 'Đang tắt'
                : isEmailConfigured
                  ? 'Đã cấu hình'
                  : 'Chưa đầy đủ'
              : 'Đang tải...'}
          </span>
          <span className="sa-kpi-sub">
            {(config.recipientEmails || []).length} người nhận tự động
          </span>
        </div>

        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Cổng đăng ký mở</span>
          <span className="sa-kpi-value is-navy">{loaded ? `${openPortalsCount}/3` : '--'}</span>
          <span className="sa-kpi-sub">
            {loaded
              ? `Sự kiện ${portalConfig.eventPortal.registrationOpen ? 'mở' : 'đóng'} · LED ${
                  portalConfig.ledPortal.registrationOpen ? 'mở' : 'đóng'
                } · Ảnh ${portalConfig.photoPortal.registrationOpen ? 'mở' : 'đóng'}`
              : 'Đang tải...'}
          </span>
        </div>

        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Tài khoản Super</span>
          <span className="sa-kpi-value">{ALLOWED_GOOGLE_ADMIN_EMAILS.length}</span>
          <span className="sa-kpi-sub">{ALLOWED_GOOGLE_ADMIN_EMAILS[0]}</span>
        </div>
      </section>

      <section className="sa-card" aria-label="Lối tắt quản trị">
        <div className="sa-card-head">
          <h2 className="sa-card-title">Lối tắt nhanh</h2>
        </div>
        <div className="sa-card-body">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {quickLinks.map((mod) => (
              <Link key={mod.id} href={mod.href} className="sa-btn">
                <span style={{ width: 15, height: 15, display: 'inline-flex', alignItems: 'center' }}>
                  <SystemModuleIcon name={mod.icon} />
                </span>
                <span>{mod.label}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="sa-card" aria-label="Hoạt động gần đây">
        <div className="sa-card-head">
          <h2 className="sa-card-title">Nhật ký gần đây</h2>
          <Link href="/system-admin/logs/" className="sa-btn sa-btn-sm">
            Xem tất cả
          </Link>
        </div>
        {logs.length === 0 ? (
          <div className="sa-empty">Chưa có nhật ký nào.</div>
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Mã hồ sơ</th>
                  <th>Hành động</th>
                  <th>Người thực hiện</th>
                  <th>Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {logs.slice(0, 5).map((item, idx) => (
                  <tr key={item.id || `${item.targetId}_${item.timestamp}_${idx}`}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {item.timestamp ? new Date(item.timestamp).toLocaleString('vi-VN') : '--'}
                    </td>
                    <td className="sa-mono">{item.refCode || item.targetId || '--'}</td>
                    <td>
                      <span className="sa-badge">{item.action}</span>
                    </td>
                    <td>{item.actorName || '--'}</td>
                    <td>{item.details || '--'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
