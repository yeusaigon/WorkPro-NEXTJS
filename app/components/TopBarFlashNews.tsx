'use client';

import Link from 'next/link';

interface TopBarFlashNewsProps {
  accountName?: string | null;
  accountEmail?: string | null;
  isSuperAdmin?: boolean;
}

const TOPBAR_EXTERNAL_LINKS = [
  { label: 'Web IUH', href: 'https://iuh.edu.vn/' },
  { label: 'Web ICC', href: 'https://icc.iuh.edu.vn/web/' },
  { label: 'eOffice', href: 'https://gv.iuh.edu.vn/' },
];

export default function TopBarFlashNews({
  accountName,
  accountEmail,
  isSuperAdmin = false,
}: TopBarFlashNewsProps) {
  return (
    <div
      className="iuh-topbar"
      role="region"
      aria-label="Liên kết hệ thống IUH và tài khoản quản trị"
    >
      <div className="iuh-topbar-inner">
        <nav className="iuh-topbar-links" aria-label="Liên kết nhanh IUH">
          {TOPBAR_EXTERNAL_LINKS.map((item, idx) => (
            <span key={item.href} className="iuh-topbar-link-item">
              {idx > 0 && (
                <span className="iuh-topbar-link-sep" aria-hidden="true">
                  ·
                </span>
              )}
              <a
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="iuh-topbar-link"
              >
                {item.label}
              </a>
            </span>
          ))}
        </nav>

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
