'use client';

import './nghiep-vu.css';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import PublicHeader from '@/app/components/PublicHeader';
import PublicFooter from '@/app/components/PublicFooter';
import { getFirebaseAuth } from '@/lib/firebase';
import { ADMIN_GATE_PATH, isAuthorizedIccUser } from '@/lib/admin-auth-guard';

interface SystemModule {
  title: string;
  tag: string;
  desc: string;
  targetPath: string;
  dev?: boolean;
}

const CORE_ICC_MODULES: SystemModule[] = [
  {
    title: 'Điều phối Sự kiện Doanh nghiệp',
    tag: 'Nghiệp vụ chính',
    desc: 'Tiếp nhận, kiểm tra trùng lịch và thẩm định hồ sơ đặt bàn, booth, hội trường, backdrop; hỗ trợ hậu kiểm và xuất biểu mẫu biên bản.',
    targetPath: '/admin/business/',
  },
  {
    title: 'Quản lý Màn hình LED Nhà H',
    tag: 'Phòng Truyền thống',
    desc: 'Kiểm tra đường dẫn file thiết kế 3328 × 832 px từ các Khoa/Viện/Đơn vị, phê duyệt hoặc phản hồi chỉnh sửa và khóa khung giờ phát tránh trùng.',
    targetPath: '/admin/led/',
  },
  {
    title: 'Nhiếp ảnh & Tác nghiệp Sự kiện',
    tag: 'Đồng bộ Google Sheet',
    desc: 'Đồng bộ lịch tác nghiệp hàng tuần từ bảng công tác trực tuyến, phân công, lọc theo nhân sự và đối chiếu album trên kho ảnh ICC.',
    targetPath: '/admin/schedule/',
  },
  {
    title: 'Tin tức & Truyền thông',
    tag: 'Biên tập',
    desc: 'Quản lý tin bài, theo dõi tiến độ biên tập và tổng hợp các hoạt động truyền thông nổi bật của Trường.',
    targetPath: '/admin/news/',
  },
];

const WORKSPACE_MODULES: SystemModule[] = [
  {
    title: 'Cập nhật công việc',
    tag: 'Cá nhân',
    desc: 'Quản lý đầu việc hàng ngày của chuyên viên theo trạng thái thực hiện, mức độ ưu tiên và thời hạn hoàn thành.',
    targetPath: '/admin/',
  },
  {
    title: 'Nhật ký công việc',
    tag: 'Lưu vết',
    desc: 'Theo dõi lịch sử các công việc đã hoàn tất theo mốc thời gian để phục vụ tra soát và tổng kết công tác.',
    targetPath: '/admin/journal/',
  },
  {
    title: 'Việc định kỳ',
    tag: 'Mẫu tự động',
    desc: 'Lưu sẵn các đầu việc lặp lại theo tuần hoặc tháng để khởi tạo nhanh mà không phải nhập lại thủ công.',
    targetPath: '/admin/templates/',
  },
  {
    title: 'Báo cáo tháng',
    tag: 'Tổng hợp & In xuất',
    desc: 'Tự động tổng hợp số liệu công việc cá nhân, nhiếp ảnh và tin tức thành mẫu báo cáo tổng hợp / lãnh đạo.',
    targetPath: '/admin/report/',
  },
  {
    title: 'Cài đặt hệ thống',
    tag: 'Cấu hình',
    desc: 'Thiết lập quy tắc kiểm tra thời hạn nộp hồ sơ, thông số đồng bộ và cấu hình vận hành cổng dịch vụ.',
    targetPath: '/admin/settings/',
  },
  {
    title: 'Đa phương tiện / CTV / Tổ Công đoàn',
    tag: 'Đang phát triển',
    desc: 'Các phân hệ bổ trợ quản lý sản xuất video, điều phối cộng tác viên truyền thông và hoạt động Tổ Công đoàn.',
    targetPath: '/admin/video/',
    dev: true,
  },
];

export default function NghiepVuIccPage() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, (u) => {
      setSignedIn(isAuthorizedIccUser(u));
    });
  }, []);

  const targetEntryPath = signedIn ? '/admin/' : ADMIN_GATE_PATH;

  return (
    <div className="nv-page">
      <PublicHeader />

      <section className="nv-hero">
        <div className="nv-hero-inner">
          <div className="nv-hero-copy">
            <span className="nv-eyebrow">Cổng điều hành nội bộ ICC</span>
            <h1 className="nv-title">Hệ thống Nghiệp vụ Trung tâm Thông tin - Truyền thông</h1>
            <p className="nv-desc">
              Không gian làm việc tập trung dành cho cán bộ, chuyên viên ICC trong việc tiếp nhận hồ sơ sự kiện, kiểm duyệt nội dung LED Nhà H, theo dõi lịch tác nghiệp và tổng hợp báo cáo tháng.
            </p>
            <div className="nv-hero-actions">
              <Link href={targetEntryPath} className="nv-btn-gold">
                <span>{signedIn ? 'Mở Bảng điều khiển (/admin/)' : 'Đăng nhập Cổng Nghiệp vụ'}</span>
              </Link>
              <a href="#phan-he" className="nv-btn-glass">
                <span>Xem các phân hệ chức năng</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      <main id="phan-he" className="nv-container">
        <section aria-labelledby="core-modules-heading">
          <div className="nv-section-head">
            <div>
              <h2 id="core-modules-heading" className="nv-section-title">
                Phân hệ Nghiệp vụ Trung tâm
              </h2>
              <p className="nv-section-sub">
                Các chức năng xử lý hồ sơ từ cổng công khai và đồng bộ lịch công tác toàn Trường.
              </p>
            </div>
          </div>

          <div className="nv-grid-2">
            {CORE_ICC_MODULES.map((mod) => (
              <article key={mod.title} className="nv-card">
                <div className="nv-card-top">
                  <h3 className="nv-card-title">{mod.title}</h3>
                  <span className="nv-pill">{mod.tag}</span>
                </div>
                <p className="nv-card-desc">{mod.desc}</p>
                <div className="nv-card-meta">
                  <span>Phân hệ nội bộ ICC</span>
                  <Link href={signedIn ? mod.targetPath : ADMIN_GATE_PATH} className="nv-card-link">
                    {signedIn ? 'Truy cập phân hệ' : 'Đăng nhập để sử dụng'}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="workspace-modules-heading">
          <div className="nv-section-head">
            <div>
              <h2 id="workspace-modules-heading" className="nv-section-title">
                Tác vụ Cá nhân, Báo cáo &amp; Cấu hình
              </h2>
              <p className="nv-section-sub">
                Quản lý tiến độ công việc hàng ngày, tổng hợp báo cáo tháng và mở rộng phân hệ chuyên môn.
              </p>
            </div>
          </div>

          <div className="nv-grid-3">
            {WORKSPACE_MODULES.map((mod) => (
              <article key={mod.title} className="nv-card">
                <div className="nv-card-top">
                  <h3 className="nv-card-title">{mod.title}</h3>
                  <span className={`nv-pill ${mod.dev ? 'is-dev' : ''}`}>{mod.tag}</span>
                </div>
                <p className="nv-card-desc">{mod.desc}</p>
                <div className="nv-card-meta">
                  <span>{mod.dev ? 'Lộ trình bổ sung' : 'Sẵn sàng vận hành'}</span>
                  <Link href={signedIn ? mod.targetPath : ADMIN_GATE_PATH} className="nv-card-link">
                    {signedIn ? 'Mở trang' : 'Đăng nhập'}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <aside className="nv-access-box" aria-label="Hướng dẫn truy cập nội bộ">
          <div className="nv-access-copy">
            <h3>Xác thực &amp; Phân quyền truy cập nội bộ</h3>
            <p>
              Cán bộ và chuyên viên ICC sử dụng tài khoản Email/Mật khẩu được cấp phát hoặc đăng nhập Quản trị Google Allowlist tại cổng xác thực nội bộ. Mọi dữ liệu chi tiết hồ sơ và tác nghiệp đều tách biệt an toàn với giao diện tra cứu công khai.
            </p>
          </div>
          <Link href={targetEntryPath} className="nv-btn-navy">
            <span>{signedIn ? 'Vào Khu vực Quản trị' : 'Đi tới Cổng Đăng nhập ICC'}</span>
          </Link>
        </aside>
      </main>

      <PublicFooter />
    </div>
  );
}
