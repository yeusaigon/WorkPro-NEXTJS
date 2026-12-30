'use client';

import '../../report/report.css';
import '../exec-dashboard.css';
import './extension.css';
import Link from 'next/link';
import { useState } from 'react';

const PACKAGE_FILES = [
  { name: 'manifest.json', desc: 'Cấu hình Manifest V3 & phạm vi hoạt động duy nhất trên lịch ICC', size: '624 B' },
  { name: 'content.js', desc: 'Bộ quét 1 chiều & bộ lọc chống trùng lặp 2 lớp gửi sang WorkFlow', size: '44 KB' },
  { name: 'xlsx.full.min.js', desc: 'Thư viện SheetJS xử lý xuất bảng tính Excel (.xlsx) ngoại tuyến', size: '861 KB' },
  { name: 'icon.png', desc: 'Biểu tượng nhận diện ICC WorkFlow (128×128 px)', size: '831 B' },
  { name: 'README.md', desc: 'Tài liệu hướng dẫn cài đặt & cam kết bảo mật', size: '2.0 KB' },
];

const BENEFITS = [
  {
    kicker: 'Lấy lịch nhanh',
    title: 'Tải lịch cả tháng chỉ trong vài giây',
    desc: 'Tự động đọc các tuần trong tháng trên trang lịch công tác ICC, thay cho việc sao chép từng dòng thủ công.',
  },
  {
    kicker: 'Chống trùng lặp',
    title: 'Tự bỏ qua việc đã đồng bộ',
    desc: 'Khi lấy lại lịch mới, tiện ích bỏ qua sự kiện đã gửi trước đó và phần mềm kiểm tra lại để không tạo việc trùng.',
  },
  {
    kicker: 'Gom nhóm việc',
    title: 'Gộp ngày liên tiếp & phân loại sẵn',
    desc: 'Sự kiện kéo dài nhiều ngày được gom thành một đầu việc và gắn sẵn nhóm để đưa vào báo cáo tháng.',
  },
  {
    kicker: 'Xuất file Excel',
    title: 'Tải bảng lịch dạng .xlsx',
    desc: 'Xuất thẳng bảng lịch công tác tháng (Ngày, Thứ, Giờ, Địa điểm, Phân công) sang file Excel tiếng Việt.',
  },
];

const SECURITY_GUARANTEES = [
  {
    title: 'Không xin quyền nhạy cảm',
    desc: 'Tiện ích không đọc cookie, lịch sử duyệt web, các tab khác hay lưu thông tin trình duyệt.',
  },
  {
    title: 'Chỉ chạy trên trang lịch ICC',
    desc: 'Tiện ích chỉ hoạt động khi bạn mở đúng địa chỉ https://icc.iuh.edu.vn/online/modules/lichcongtac/*.',
  },
  {
    title: 'Xử lý tại máy, không qua máy chủ ngoài',
    desc: 'Dữ liệu lấy trực tiếp từ bảng lịch đang mở và chuyển thẳng sang phần mềm công việc.',
  },
  {
    title: 'Mã nguồn rõ ràng',
    desc: 'Gói .zip không mã hóa ẩn, có thể mở kiểm tra trực tiếp tệp manifest.json và content.js trước khi cài.',
  },
];

export default function ChromeExtensionPage() {
  const [copiedKey, setCopiedKey] = useState<'ext' | 'icc' | null>(null);

  const handleCopy = async (text: string, key: 'ext' | 'icc') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore clipboard failures on restricted contexts
    }
  };

  return (
    <div className="dash-wrap">
      <div className="dash-shell">
        <div className="dash-toolbar">
          <div className="dash-toolbar-left">
            <div className="dash-title-wrap">
              <h1 className="dash-title">Tiện ích Chrome — Lấy lịch công tác ICC</h1>
              <p className="dash-subtitle">
                <span>Phiên bản 2.3.0 · Đồng bộ lịch &amp; tránh trùng việc</span>
              </p>
            </div>
          </div>

          <div className="dash-toolbar-right">
            <Link href="/admin/" className="rp-btn-action" style={{ textDecoration: 'none' }}>
              Cập nhật công việc &rarr;
            </Link>
            <Link href="/admin/dashboard/" className="rp-btn-action" style={{ textDecoration: 'none' }}>
              &larr; Bảng điều hành
            </Link>
          </div>
        </div>

        <div className="dash-body">
          {/* Primary Package Download Banner */}
          <div
            className="rp-card"
            style={{
              padding: 18,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              flexWrap: 'wrap',
              background: '#f8fafc',
              borderLeft: '4px solid #21409a',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 380px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="rp-kpi-badge kpi-blue">Chrome Extension (.zip)</span>
                <span className="rp-kpi-badge kpi-green">Chống trùng lặp 2 lớp</span>
                <strong style={{ fontSize: 15, color: '#0f172a' }}>
                  ICC WorkFlow - Đồng bộ Lịch Công tác (v2.3.0)
                </strong>
              </div>
              <p style={{ margin: 0, fontSize: 12.5, color: '#475569', lineHeight: 1.55 }}>
                Tệp <code>icc-workflow-extension.zip</code> (324 KB). Đồng bộ lại lịch công tác từ{' '}
                <code>icc.iuh.edu.vn</code> bất cứ lúc nào: tự động bỏ qua sự kiện đã tồn tại trên
                phần mềm, chỉ giữ lại việc mới phát sinh hoặc xuất Excel chỉ với 1 lần nhấn.
              </p>
            </div>

            <a
              href="/downloads/icc-workflow-extension.zip"
              download="icc-workflow-extension.zip"
              className="rp-btn-action rp-btn-docx"
              style={{
                textDecoration: 'none',
                padding: '0 18px',
                minHeight: 40,
                background: '#21409a',
                borderColor: '#21409a',
                color: '#ffffff',
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>Tải gói cài đặt v2.3.0 (.zip)</span>
            </a>
          </div>

          {/* Tiện ích & Hiệu quả mang lại */}
          <div className="ext-benefits-grid" aria-label="Tiện ích và hiệu quả của phần mở rộng">
            {BENEFITS.map((b) => (
              <div key={b.title} className="ext-benefit-card">
                <span className="ext-benefit-kicker">{b.kicker}</span>
                <h3 className="ext-benefit-title">{b.title}</h3>
                <p className="ext-benefit-desc">{b.desc}</p>
              </div>
            ))}
          </div>

          {/* Hình minh họa thao tác 3 bước */}
          <div className="rp-card">
            <div className="rp-card-header">
              <h3 className="rp-card-title">Minh họa 3 bước cài đặt &amp; sử dụng</h3>
              <span className="rp-badge-muted">3 bước ngắn gọn</span>
            </div>

            <div className="ext-visual-grid">
              {/* Illustration 1: chrome://extensions */}
              <div className="ext-visual-card">
                <div className="ext-mockup-stage">
                  <div className="ext-mockup-win">
                    <div className="ext-mockup-bar">
                      <span>chrome://extensions</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#21409a', fontWeight: 700 }}>
                        Developer mode
                        <span style={{ width: 22, height: 12, borderRadius: 99, background: '#21409a', display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', padding: 2 }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ffffff' }} />
                        </span>
                      </span>
                    </div>
                    <div className="ext-mockup-body">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ padding: '4px 9px', borderRadius: 4, background: '#21409a', color: '#fff', fontWeight: 700, fontSize: 10.5 }}>
                          Load unpacked
                        </span>
                        <span style={{ fontSize: 10.5, color: '#64748b' }}>→ Chọn thư mục đã giải nén</span>
                      </div>
                      <div style={{ border: '1px solid #cbd5e1', borderRadius: 5, padding: '7px 9px', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 11, color: '#0f172a' }}>ICC WorkFlow</div>
                          <div style={{ fontSize: 10, color: '#64748b' }}>v2.3.0 · Đã kích hoạt</div>
                        </div>
                        <span style={{ fontSize: 10, fontWeight: 700, color: '#15803d', background: '#dcfce7', padding: '2px 6px', borderRadius: 4 }}>ON</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="ext-visual-caption">
                  <span className="ext-visual-step">Hình 1 · Cài đặt Chrome</span>
                  <h4>Nạp tiện ích một lần duy nhất</h4>
                  <p>Bật Developer mode ở góc phải trang chrome://extensions rồi chọn Load unpacked tới thư mục giải nén.</p>
                </div>
              </div>

              {/* Illustration 2: icc.iuh.edu.vn toolbar */}
              <div className="ext-visual-card">
                <div className="ext-mockup-stage">
                  <div className="ext-mockup-win">
                    <div className="ext-mockup-bar">
                      <span>icc.iuh.edu.vn/.../lichcongtac/</span>
                      <span style={{ color: '#15803d', fontWeight: 700 }}>HTTPS</span>
                    </div>
                    <div className="ext-mockup-body">
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                        <span style={{ padding: '4px 8px', borderRadius: 4, background: '#f1f5f9', border: '1px solid #cbd5e1', color: '#475569', fontSize: 10 }}>
                          Đăng ký lịch
                        </span>
                        <span style={{ padding: '4px 8px', borderRadius: 4, background: '#21409a', color: '#fff', fontWeight: 700, fontSize: 10 }}>
                          Đẩy sang ICC WorkFlow
                        </span>
                        <span style={{ padding: '4px 8px', borderRadius: 4, background: '#15803d', color: '#fff', fontWeight: 700, fontSize: 10 }}>
                          Xuất Excel
                        </span>
                      </div>
                      <div style={{ border: '1px solid #bfdbfe', background: '#eff6ff', borderRadius: 5, padding: '6px 8px', fontSize: 10.5, color: '#1e3a8a', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ display: 'inline-block', width: 11, height: 11, borderRadius: 3, background: '#21409a', color: '#fff', textAlign: 'center', lineHeight: '11px', fontSize: 9, fontWeight: 800 }}>✓</span>
                        <span>Bỏ qua sự kiện đã đồng bộ trước đó</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="ext-visual-caption">
                  <span className="ext-visual-step">Hình 2 · Cổng Lịch ICC</span>
                  <h4>Quét tháng &amp; lọc tại trình duyệt</h4>
                  <p>Nhấn Đẩy sang ICC WorkFlow, chọn tháng/năm. Tiện ích tự bỏ qua các lịch đã đồng bộ ở lượt trước.</p>
                </div>
              </div>

              {/* Illustration 3: Deduplication preview in /admin/ */}
              <div className="ext-visual-card">
                <div className="ext-mockup-stage">
                  <div className="ext-mockup-win">
                    <div className="ext-mockup-bar">
                      <span>Đối soát dữ liệu trên phần mềm</span>
                      <span style={{ color: '#21409a', fontWeight: 700 }}>Đang mở</span>
                    </div>
                    <div className="ext-mockup-body">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, padding: '5px 7px', borderRadius: 4, background: '#f8fafc', border: '1px dashed #cbd5e1', opacity: 0.72 }}>
                        <span style={{ fontSize: 10.5, color: '#475569' }}>☐ Họp giao ban đầu tuần</span>
                        <span style={{ fontSize: 9.5, fontWeight: 700, color: '#64748b', background: '#e2e8f0', padding: '1px 5px', borderRadius: 3 }}>Đã có · Bỏ qua</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, padding: '5px 7px', borderRadius: 4, background: '#eff6ff', border: '1px solid #93c5fd' }}>
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: '#0f172a' }}>☑ Lễ ký kết hợp tác DN</span>
                        <span style={{ fontSize: 9.5, fontWeight: 700, color: '#21409a', background: '#dbeafe', padding: '1px 5px', borderRadius: 3 }}>Mới · Chọn nạp</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="ext-visual-caption">
                  <span className="ext-visual-step">Hình 3 · Đối soát phần mềm</span>
                  <h4>Tự động phát hiện việc đã tồn tại</h4>
                  <p>Hệ thống so khớp ngày + tiêu đề với cơ sở dữ liệu thật, bỏ chọn việc cũ và chỉ nạp đầu việc mới phát sinh.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="rp-grid-2">
            {/* Installation Steps */}
            <div className="rp-card">
              <div className="rp-card-header">
                <h3 className="rp-card-title">Hướng dẫn cài đặt &amp; đồng bộ lại (4 bước)</h3>
              </div>
              <div style={{ padding: 16, fontSize: 13, color: '#334155', lineHeight: 1.65 }}>
                <ol style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <li>
                    Nhấn <strong>Tải gói cài đặt v2.3.0 (.zip)</strong> ở trên và giải nén tệp{' '}
                    <code>icc-workflow-extension.zip</code> vào một thư mục cố định trên máy tính
                    (không xóa thư mục sau khi cài).
                  </li>
                  <li>
                    Mở Google Chrome, truy cập địa chỉ <code>chrome://extensions</code>{' '}
                    <button
                      type="button"
                      onClick={() => handleCopy('chrome://extensions', 'ext')}
                      style={{
                        marginLeft: 4,
                        padding: '2px 7px',
                        fontSize: 11,
                        fontWeight: 600,
                        borderRadius: 4,
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: copiedKey === 'ext' ? '#15803d' : '#1e3a8a',
                        cursor: 'pointer',
                      }}
                    >
                      {copiedKey === 'ext' ? 'Đã chép' : 'Sao chép'}
                    </button>{' '}
                    và bật <strong>Developer mode (Chế độ nhà phát triển)</strong> ở góc trên bên phải.
                  </li>
                  <li>
                    Chọn <strong>Load unpacked (Tải tiện ích đã giải nén)</strong> và chọn thư mục{' '}
                    <code>icc-workflow-extension</code> vừa giải nén. (Nếu nâng cấp từ bản cũ, chỉ cần ghi đè thư mục và bấm nút làm mới tiện ích).
                  </li>
                  <li>
                    Mở trang lịch cổng trường{' '}
                    <code>https://icc.iuh.edu.vn/online/modules/lichcongtac/</code>{' '}
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy('https://icc.iuh.edu.vn/online/modules/lichcongtac/', 'icc')
                      }
                      style={{
                        marginLeft: 4,
                        padding: '2px 7px',
                        fontSize: 11,
                        fontWeight: 600,
                        borderRadius: 4,
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: copiedKey === 'icc' ? '#15803d' : '#1e3a8a',
                        cursor: 'pointer',
                      }}
                    >
                      {copiedKey === 'icc' ? 'Đã chép' : 'Sao chép'}
                    </button>
                    . Khi tuần mới có thêm lịch, chỉ cần nhấn lại <strong>Đẩy sang ICC WorkFlow</strong> — mọi việc cũ đã có sẽ tự động được bỏ qua.
                  </li>
                </ol>
              </div>
            </div>

            {/* Package Contents & Security Scope */}
            <div className="rp-card">
              <div className="rp-card-header">
                <h3 className="rp-card-title">Thành phần gói cài đặt (.zip)</h3>
                <span className="rp-badge-muted">5 tệp</span>
              </div>
              <div className="rp-table-wrapper">
                <table className="rp-table">
                  <thead>
                    <tr>
                      <th>Tệp trong gói</th>
                      <th>Chức năng</th>
                      <th style={{ width: 90, textAlign: 'right' }}>Dung lượng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PACKAGE_FILES.map((f) => (
                      <tr key={f.name}>
                        <td style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 12, color: '#1e3a8a' }}>
                          {f.name}
                        </td>
                        <td style={{ fontSize: 12.5, color: '#334155' }}>{f.desc}</td>
                        <td style={{ textAlign: 'right', fontSize: 12, color: '#64748b' }}>
                          {f.size}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Bảo mật & An toàn thông tin */}
          <div className="rp-card">
            <div className="rp-card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#21409a" strokeWidth="2.1" aria-hidden="true">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
                <h3 className="rp-card-title">An toàn &amp; bảo mật thông tin</h3>
              </div>
              <span className="rp-kpi-badge kpi-green">Xem trực tiếp mã nguồn</span>
            </div>

            <div className="ext-sec-grid">
              {SECURITY_GUARANTEES.map((item) => (
                <div key={item.title} className="ext-sec-item">
                  <strong>{item.title}</strong>
                  <p>{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
