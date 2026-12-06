'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ALLOWED_GOOGLE_ADMIN_EMAILS } from '@/lib/admin-auth-guard';
import { DEFAULT_EVENT_NOTIFICATION_CONFIG } from '@/lib/event-booking-constants';
import { fetchEventActivityLogs } from '@/lib/event-booking-service';
import type { EventActivityLog, EventNotificationConfig } from '@/lib/event-booking-types';
import { getEventNotificationConfig } from '@/lib/event-email-service';
import { SYSTEM_MODULES } from './modules';
import { SystemModuleIcon } from './layout';

export default function SystemAdminOverviewPage() {
  const [config, setConfig] = useState<EventNotificationConfig>(DEFAULT_EVENT_NOTIFICATION_CONFIG);
  const [logs, setLogs] = useState<EventActivityLog[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.allSettled([getEventNotificationConfig(), fetchEventActivityLogs(15)]).then(
      ([cfgRes, logsRes]) => {
        if (!active) return;
        if (cfgRes.status === 'fulfilled') setConfig(cfgRes.value);
        if (logsRes.status === 'fulfilled') setLogs(logsRes.value);
        setLoaded(true);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  const childModules = SYSTEM_MODULES.filter((m) => m.id !== 'overview');
  const isEmailConfigured = Boolean(
    config.emailjsServiceId?.trim() &&
      config.emailjsTemplateStaffId?.trim() &&
      config.emailjsPublicKey?.trim()
  );

  return (
    <div className="sa-wrap">
      <header className="sa-header">
        <div className="sa-title-group">
          <h1>Tổng quan Quản trị Hệ thống</h1>
          <span className="sa-pill">Super Admin Hub</span>
        </div>
        <div className="sa-header-actions">
          <Link href="/system-admin/users/" className="sa-btn sa-btn-primary">
            Quản lý Người dùng
          </Link>
          <Link href="/system-admin/config/" className="sa-btn">
            Quy chế &amp; EmailJS
          </Link>
          <Link href="/admin/dashboard/" className="sa-btn">
            Sang Khu vực Chuyên viên
          </Link>
        </div>
      </header>

      <section className="sa-kpi-grid" aria-label="Thông số hệ thống">
        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Kiểm tra 10 ngày làm việc</span>
          <span className="sa-kpi-value is-navy">
            {config.tenDayRuleMode === 'strict' ? 'Bắt buộc chặt' : 'Cảnh báo mềm'}
          </span>
          <span className="sa-kpi-sub">
            Hotline công khai: {config.hotlinePhone || 'Chưa thiết lập'}
          </span>
        </div>

        <div className="sa-kpi-card">
          <span className="sa-kpi-label">EmailJS Thông báo</span>
          <span className="sa-kpi-value">
            {loaded
              ? !config.enabled
                ? 'Đang tắt'
                : isEmailConfigured
                  ? 'Đã cấu hình'
                  : 'Chưa đầy đủ'
              : 'Đang kiểm tra...'}
          </span>
          <span className="sa-kpi-sub">
            {(config.recipientEmails || []).length} địa chỉ nhận tự động
          </span>
        </div>

        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Nhật ký Vận hành</span>
          <span className="sa-kpi-value is-navy">{loaded ? logs.length : '--'}</span>
          <span className="sa-kpi-sub">Bản ghi gần nhất trên Firestore</span>
        </div>

        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Google Allowlist</span>
          <span className="sa-kpi-value">{ALLOWED_GOOGLE_ADMIN_EMAILS.length}</span>
          <span className="sa-kpi-sub">{ALLOWED_GOOGLE_ADMIN_EMAILS[0]}</span>
        </div>
      </section>

      <section aria-label="Các module điều khiển">
        <div className="sa-card">
          <div className="sa-card-head">
            <div>
              <h2 className="sa-card-title">Các Module Điều khiển Hệ thống</h2>
              <p className="sa-card-desc">
                Kiến trúc module độc lập, đồng nhất chuẩn giao diện quản trị và sẵn sàng mở rộng thêm phân hệ mới.
              </p>
            </div>
          </div>
          <div className="sa-card-body">
            <div className="sa-module-grid">
              {childModules.map((mod) => (
                <Link key={mod.id} href={mod.href} className="sa-module-card">
                  <div>
                    <div className="sa-module-top">
                      <div>
                        <div className="sa-module-group">{mod.groupTitle}</div>
                        <h3 className="sa-module-name">{mod.label}</h3>
                      </div>
                      <span className="sa-module-icon">
                        <SystemModuleIcon name={mod.icon} />
                      </span>
                    </div>
                    <p className="sa-module-summary" style={{ marginTop: 8 }}>
                      {mod.summary}
                    </p>
                  </div>
                  <div className="sa-module-foot">
                    <span>Truy cập phân hệ</span>
                    <span aria-hidden="true">&rarr;</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="sa-card" aria-label="Hoạt động gần đây">
        <div className="sa-card-head">
          <div>
            <h2 className="sa-card-title">Nhật ký gần đây</h2>
            <p className="sa-card-desc">5 thao tác mới nhất được hệ thống ghi nhận.</p>
          </div>
          <Link href="/system-admin/logs/" className="sa-btn">
            Xem tất cả nhật ký
          </Link>
        </div>
        {logs.length === 0 ? (
          <div className="sa-empty">Chưa có bản ghi nhật ký nào.</div>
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
