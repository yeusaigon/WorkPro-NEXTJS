'use client';

import Link from 'next/link';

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
  if (!accountName) {
    return null;
  }

  return (
    <div
      className="iuh-topbar"
      role="region"
      aria-label="Thanh tài khoản quản trị"
    >
      <div className="iuh-topbar-inner">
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
      </div>
    </div>
  );
}
