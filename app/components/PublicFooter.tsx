import Link from 'next/link';
import { IuhThreeArrowsSvg } from './IuhMotifs';
import { ICC_EVENT_DRIVE_FOLDER_URL } from '@/lib/event-booking-constants';

export default function PublicFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="iuh-site-footer">
      <IuhThreeArrowsSvg className="iuh-footer-motif-bg" opacity={0.07} />

      <div className="iuh-footer-inner">
        <div className="iuh-footer-grid">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/logo-icc-white.png"
              alt="Trung tâm Thông tin - Truyền thông IUH"
              className="iuh-footer-logo"
            />
            <p className="iuh-footer-org">TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP THÀNH PHỐ HỒ CHÍ MINH</p>
            <p className="iuh-footer-unit">TRUNG TÂM THÔNG TIN - TRUYỀN THÔNG (ICC)</p>

            <div className="iuh-footer-meta">
              <div className="iuh-footer-meta-row">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>
                  Tầng 4, Tòa nhà T · 12 Nguyễn Văn Bảo, phường Hạnh Thông, Thành phố Hồ Chí Minh
                </span>
              </div>
              <div className="iuh-footer-meta-row">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
                </svg>
                <span>
                  Điện thoại: <a href="tel:02838940390">0283.8940.390</a> (máy lẻ 829)
                </span>
              </div>
              <div className="iuh-footer-meta-row">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect width="20" height="16" x="2" y="4" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
                <span>
                  Email: <a href="mailto:dhcn@iuh.edu.vn">dhcn@iuh.edu.vn</a>
                </span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="iuh-footer-col-title">Dịch vụ Trực tuyến</h4>
            <ul className="iuh-footer-links">
              <li>
                <Link href="/su-kien/">Lịch mặt bằng sự kiện (Nhà H, D, E4, A7)</Link>
              </li>
              <li>
                <Link href="/su-kien/dang-ky/">Đăng ký phối hợp tổ chức sự kiện (QĐ 919)</Link>
              </li>
              <li>
                <Link href="/su-kien/">Tra cứu tình trạng hồ sơ sự kiện</Link>
              </li>
              <li>
                <a href={ICC_EVENT_DRIVE_FOLDER_URL} target="_blank" rel="noopener noreferrer">
                  Kho Biểu mẫu &amp; Hồ sơ sự kiện (Drive)
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="iuh-footer-col-title">Hệ sinh thái Cổng IUH</h4>
            <ul className="iuh-footer-links">
              <li>
                <a href="https://www.iuh.edu.vn" target="_blank" rel="noopener noreferrer">
                  Cổng Thông tin Điện tử IUH (iuh.edu.vn)
                </a>
              </li>
              <li>
                <a href="https://icc.iuh.edu.vn/web/" target="_blank" rel="noopener noreferrer">
                  Trang Tin tức &amp; Hoạt động ICC
                </a>
              </li>
              <li>
                <a
                  href="https://icc.iuh.edu.vn/web/he-thong-nhan-dien-thuong-hieu/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Bộ Nhận diện Thương hiệu IUH 2025
                </a>
              </li>
              <li>
                <a
                  href="https://anhtotnghiep.iuh.link/tracuuanh"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Cổng Tra cứu Ảnh Tốt nghiệp
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="iuh-footer-bottom">
          <span>
            Nền tảng Chuyển đổi số Sự kiện &amp; Truyền thông ICC · Quy chuẩn QĐ 3186 &amp; QĐ 688
          </span>
          <span>
            &copy; {year} Trung tâm Thông tin - Truyền thông (ICC) IUH · Phát triển bởi Phan Minh Trí (
            <a href="https://www.appsviet.com/" target="_blank" rel="noopener noreferrer">
              AppsViet Projects
            </a>
            ).
          </span>
        </div>
      </div>
    </footer>
  );
}
