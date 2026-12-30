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
    scope: 'Trang chủ (/), Lịch & đăng ký Đặt bàn (/su-kien/), LED Nhà H (/led-nha-h/), Chụp hình (/chup-hinh/).',
    dataAccess: 'Xem lịch trống, tra cứu hồ sơ bằng SĐT và gửi đăng ký mới.',
  },
  {
    role: 'Cán bộ ICC nội bộ',
    authMethod: 'Email & Mật khẩu (/gate-icc/)',
    scope: 'Toàn bộ khu vực /admin/* (Công việc, Đặt bàn, LED, Chụp hình, Tin tức, Công đoàn, Báo cáo).',
    dataAccess: 'Duyệt/xử lý hồ sơ, cập nhật việc cá nhân và xuất báo cáo. Không sửa cấu hình hệ thống.',
  },
  {
    role: 'Super Admin',
    authMethod: 'Tài khoản Google (/gate-icc-admin/)',
    scope: 'Toàn quyền khu vực /system-admin/* và truy cập khu vực /admin/*.',
    dataAccess: 'Cấp/khóa tài khoản, chỉnh cấu hình cổng, danh mục Khoa/Viện và xem nhật ký hệ thống.',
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
          <h1>Phân quyền &amp; bảo mật</h1>
        </div>
        <div className="sa-header-actions">
          <a href="/system-admin/users/" className="sa-btn sa-btn-primary">
            Quản lý người dùng &rarr;
          </a>
        </div>
      </header>

      <section className="sa-card">
        <div className="sa-card-head">
          <div>
            <h2 className="sa-card-title">Danh sách tài khoản Super Admin</h2>
            <p className="sa-card-desc">
              Cổng đăng nhập {SUPER_ADMIN_GATE_PATH} chỉ cho phép các tài khoản Google bên dưới.
            </p>
          </div>
        </div>
        <div className="sa-card-body">
          <div className="sa-form-grid">
            <div className="sa-field">
              <span className="sa-label">Tài khoản đang đăng nhập</span>
              <div className="sa-input" style={{ display: 'flex', alignItems: 'center', background: '#f8fafc' }}>
                <span className="sa-mono">{user?.email || '--'}</span>
              </div>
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
            </div>
          </div>
        </div>
      </section>

      <section className="sa-card">
        <div className="sa-card-head">
          <div>
            <h2 className="sa-card-title">Quyền hạn theo nhóm tài khoản</h2>
          </div>
        </div>
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Nhóm tài khoản</th>
                <th>Cách đăng nhập</th>
                <th>Trang được phép vào</th>
                <th>Quyền dữ liệu</th>
              </tr>
            </thead>
            <tbody>
              {RBAC_MATRIX.map((row) => (
                <tr key={row.role}>
                  <td style={{ fontWeight: 700, color: '#0f172a' }}>{row.role}</td>
                  <td>{row.authMethod}</td>
                  <td>{row.scope}</td>
                  <td>{row.dataAccess}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
