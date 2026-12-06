'use client';

import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';
import {
  ALLOWED_GOOGLE_ADMIN_EMAILS,
  SUPER_ADMIN_GATE_PATH,
} from '@/lib/admin-auth-guard';

const RBAC_MATRIX = [
  {
    role: 'Khách / Đơn vị ngoài',
    authMethod: 'Không cần đăng nhập',
    scope: 'Cổng /, /su-kien/, /led-nha-h/ và biểu mẫu gửi hồ sơ công khai.',
    firestoreAccess: 'Đọc cấu hình Hotline/quy chế, gửi hồ sơ mới trạng thái pending.',
  },
  {
    role: 'Chuyên viên ICC nội bộ',
    authMethod: 'Email & Mật khẩu (/gate-icc/)',
    scope: 'Không gian nghiệp vụ /admin/* (Công việc, Doanh nghiệp, LED, Nhiếp ảnh, Tin tức, Báo cáo).',
    firestoreAccess: 'Đọc/ghi nghiệp vụ trong ca trực & dữ liệu cá nhân. Không sửa cấu hình hệ thống.',
  },
  {
    role: 'Quản trị cấp cao (Super Admin)',
    authMethod: 'Google Allowlist (/gate-icc-admin/)',
    scope: 'Toàn quyền /system-admin/* và truy cập chéo khu vực /admin/*.',
    firestoreAccess: 'Ghi icc_event_config, xem nhật ký hệ thống, toàn quyền quản trị theo firestore.rules.',
  },
];

export default function SystemAdminPermissionsPage() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    return onAuthStateChanged(getFirebaseAuth(), (u) => {
      setUser(u);
    });
  }, []);

  return (
    <div className="sa-wrap">
      <header className="sa-header">
        <div className="sa-title-group">
          <h1>Phân quyền &amp; Bảo mật Hệ thống</h1>
          <span className="sa-pill">RBAC Active</span>
        </div>
        <div className="sa-header-actions">
          <a href="/system-admin/users/" className="sa-btn sa-btn-primary">
            Quản lý Người dùng ICC &rarr;
          </a>
        </div>
      </header>

      <section className="sa-card">
        <div className="sa-card-head">
          <div>
            <h2 className="sa-card-title">Danh sách Google Allowlist &amp; Phiên hiện tại</h2>
            <p className="sa-card-desc">
              Cổng đăng nhập riêng {SUPER_ADMIN_GATE_PATH} chỉ chấp nhận tài khoản Google đã xác thực trong danh sách dưới đây.
            </p>
          </div>
        </div>
        <div className="sa-card-body">
          <div className="sa-form-grid">
            <div className="sa-field">
              <span className="sa-label">Tài khoản đang xác thực</span>
              <div className="sa-input" style={{ display: 'flex', alignItems: 'center', background: '#f8fafc' }}>
                <span className="sa-mono">{user?.email || '--'}</span>
              </div>
              <span className="sa-help">UID: {user?.uid || '--'}</span>
            </div>

            <div className="sa-field">
              <span className="sa-label">Email được cấp quyền Super Admin</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, paddingTop: 4 }}>
                {ALLOWED_GOOGLE_ADMIN_EMAILS.map((email) => (
                  <span key={email} className="sa-badge sa-badge-ok sa-mono">
                    {email}
                  </span>
                ))}
              </div>
              <span className="sa-help">
                Thay đổi danh sách tại lib/admin-auth-guard.ts và firestore.rules đồng bộ.
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="sa-card">
        <div className="sa-card-head">
          <div>
            <h2 className="sa-card-title">Ma trận Phân quyền Truy cập (RBAC)</h2>
            <p className="sa-card-desc">Đối chiếu phạm vi giao diện Next.js và quy tắc bảo mật Firestore Rules.</p>
          </div>
        </div>
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Nhóm tài khoản</th>
                <th>Phương thức xác thực</th>
                <th>Phạm vi giao diện</th>
                <th>Quyền Firestore Rules</th>
              </tr>
            </thead>
            <tbody>
              {RBAC_MATRIX.map((row) => (
                <tr key={row.role}>
                  <td style={{ fontWeight: 700, color: '#0f172a' }}>{row.role}</td>
                  <td>{row.authMethod}</td>
                  <td>{row.scope}</td>
                  <td>{row.firestoreAccess}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
