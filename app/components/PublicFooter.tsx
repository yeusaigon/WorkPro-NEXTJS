'use client';

import Link from 'next/link';
import { IuhThreeArrowsSvg } from './IuhMotifs';
import { useAppNotify } from './AppNotificationProvider';
import { ICC_EVENT_DRIVE_FOLDER_URL } from '@/lib/event-booking-constants';

export default function PublicFooter() {
  const year = new Date().getFullYear();
  const { openHelpCenter } = useAppNotify();

  return (
    <footer className="iuh-site-footer">
      <IuhThreeArrowsSvg className="iuh-footer-motif-bg" opacity={0.07} />

      <div className="iuh-footer-inner">
        <div className="iuh-footer-grid">
          <div>
            <div className="iuh-footer-brand-copy">
              <p className="iuh-footer-uni">TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP. HỒ CHÍ MINH</p>
              <p className="iuh-footer-unit">TRUNG TÂM THÔNG TIN - TRUYỀN THÔNG (ICC)</p>
            </div>

            <div className="iuh-footer-meta">
              <div className="iuh-footer-meta-row">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>
                  Tầng 4, Tòa nhà T · 12 Nguyễn Văn Bảo, phường Hạnh Thông, TP. Hồ Chí Minh
                </span>
              </div>
              <div className="iuh-footer-meta-row">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
                </svg>
                <span>
                  <a href="tel:02838940390">0283.8940.390</a> (máy lẻ 829)
                </span>
              </div>
              <div className="iuh-footer-meta-row">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect width="20" height="16" x="2" y="4" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
                <span>
                  <a href="mailto:dhcn@iuh.edu.vn">dhcn@iuh.edu.vn</a>
                </span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="iuh-footer-col-title">Dịch vụ trực tuyến</h4>
            <ul className="iuh-footer-links">
              <li>
                <Link href="/su-kien/?tab=lookup">Tra cứu tiến độ hồ sơ</Link>
              </li>
              <li>
                <Link href="/led-nha-h/">Màn hình LED</Link>
              </li>
              <li>
                <a href={ICC_EVENT_DRIVE_FOLDER_URL} target="_blank" rel="noopener noreferrer">
                  Kho Biểu mẫu sự kiện
                </a>
              </li>
              <li>
                <button
                  type="button"
                  className="iuh-footer-help-btn"
                  onClick={() => openHelpCenter('guide')}
                >
                  Trung tâm Trợ giúp &amp; Thông báo
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="iuh-footer-col-title">Liên kết IUH</h4>
            <ul className="iuh-footer-links">
              <li>
                <a href="https://www.iuh.edu.vn" target="_blank" rel="noopener noreferrer">
                  Cổng thông tin IUH
                </a>
              </li>
              <li>
                <a href="https://icc.iuh.edu.vn/web/" target="_blank" rel="noopener noreferrer">
                  Trang tin tức ICC
                </a>
              </li>
              <li>
                <a
                  href="https://icc.iuh.edu.vn/web/he-thong-nhan-dien-thuong-hieu/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Bộ nhận diện
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="iuh-footer-bottom">
          <span>Trạm Truyền thông ICC · Phát triển: Phan Minh Trí</span>
          <span>&copy; {year} Trung tâm Thông tin - Truyền thông (ICC) IUH</span>
        </div>
      </div>
    </footer>
  );
}
