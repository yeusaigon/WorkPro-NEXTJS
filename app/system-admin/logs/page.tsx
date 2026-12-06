'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchEventActivityLogs } from '@/lib/event-booking-service';
import type { EventActivityLog } from '@/lib/event-booking-types';
import { useAppNotify } from '@/app/components/AppNotificationProvider';

export default function SystemAdminLogsPage() {
  const appNotify = useAppNotify();
  const [logs, setLogs] = useState<EventActivityLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');

  const handleRefresh = useCallback(async () => {
    setLoading(true);
    try {
      const items = await fetchEventActivityLogs(60);
      setLogs(items);
    } catch (err) {
      appNotify.toast.error(
        err instanceof Error ? err.message : 'Không tải được nhật ký hoạt động từ Firestore.'
      );
    } finally {
      setLoading(false);
    }
  }, [appNotify]);

  useEffect(() => {
    let active = true;
    fetchEventActivityLogs(60)
      .then((items) => {
        if (!active) return;
        setLogs(items);
      })
      .catch((err) => {
        if (!active) return;
        appNotify.toast.error(
          err instanceof Error ? err.message : 'Không tải được nhật ký hoạt động từ Firestore.'
        );
      });
    return () => {
      active = false;
    };
  }, [appNotify]);

  const filteredLogs = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((item) => {
      const target = [item.refCode, item.targetId, item.action, item.actorName, item.details]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return target.includes(q);
    });
  }, [logs, keyword]);

  return (
    <div className="sa-wrap">
      <header className="sa-header">
        <div className="sa-title-group">
          <h1>Nhật ký Vận hành Hệ thống</h1>
          <span className="sa-pill">{filteredLogs.length} bản ghi</span>
        </div>
        <div className="sa-header-actions">
          <input
            type="search"
            className="sa-input"
            style={{ width: 240 }}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Lọc mã hồ sơ, người thao tác..."
            aria-label="Tìm trong nhật ký"
          />
          <button type="button" className="sa-btn" onClick={handleRefresh} disabled={loading}>
            {loading ? 'Đang tải...' : 'Làm mới'}
          </button>
        </div>
      </header>

      <section className="sa-card">
        {filteredLogs.length === 0 ? (
          <div className="sa-empty">
            {logs.length === 0
              ? 'Chưa có nhật ký hoạt động nào trong icc_event_activity_logs.'
              : 'Không tìm thấy bản ghi khớp với từ khóa lọc.'}
          </div>
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Mã hồ sơ</th>
                  <th>Hành động</th>
                  <th>Người thao tác</th>
                  <th>Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((item, idx) => (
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
