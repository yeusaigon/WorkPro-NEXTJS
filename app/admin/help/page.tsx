'use client';

import '../business/business.css';
import './help.css';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { DEFAULT_EVENT_NOTIFICATION_CONFIG } from '@/lib/event-booking-constants';
import { subscribeSitePortalConfig } from '@/lib/site-config-service';

type FaqTopicId =
  | 'all'
  | 'extension'
  | 'business_led'
  | 'schedule_news'
  | 'personal_report'
  | 'security_troubleshoot';

interface FaqItem {
  id: string;
  topic: Exclude<FaqTopicId, 'all'>;
  topicLabel: string;
  question: string;
  bullets: string[];
  note?: string;
  actionHref: string;
  actionLabel: string;
  keywords: string;
}

const TOPICS: Array<{ id: FaqTopicId; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'extension', label: 'Chrome Extension' },
  { id: 'business_led', label: 'Sự kiện DN & LED' },
  { id: 'schedule_news', label: 'Nhiếp ảnh & Tin tức' },
  { id: 'personal_report', label: 'Công việc & Báo cáo' },
  { id: 'security_troubleshoot', label: 'Bảo mật & Lỗi thường gặp' },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-ext-install',
    topic: 'extension',
    topicLabel: 'Chrome Extension',
    question: 'Cách cài đặt hoặc cập nhật Chrome Extension đồng bộ Lịch ICC v2.3.0?',
    bullets: [
      'Tải tệp icc-workflow-extension.zip (324 KB) tại trang Tiện ích Chrome và giải nén vào một thư mục cố định.',
      'Mở chrome://extensions, bật Developer mode (góc phải), chọn Load unpacked và trỏ tới thư mục vừa giải nén.',
      'Khi cập nhật bản mới: giải nén đè vào thư mục cũ rồi bấm biểu tượng Làm mới (Reload) trên thẻ tiện ích.',
    ],
    note: 'Không xóa thư mục sau khi cài vì Chrome đọc trực tiếp từ đó.',
    actionHref: '/admin/dashboard/extension/',
    actionLabel: 'Mở trang Tiện ích Chrome',
    keywords: 'cai dat chrome extension zip load unpacked developer mode',
  },
  {
    id: 'faq-ext-dedupe',
    topic: 'extension',
    topicLabel: 'Chrome Extension',
    question: 'Khi bấm "Đẩy sang ICC WorkFlow" nhiều lần trong tháng có bị trùng lịch không?',
    bullets: [
      'Không trùng nhờ cơ chế 2 lớp: Lớp 1 tại Extension v2.3.0 tự ghi nhớ các sự kiện đã đẩy trong tháng và mặc định chỉ gửi việc mới phát sinh.',
      'Lớp 2 tại trang /admin/ tự đối soát tiêu đề chuẩn hóa và ngày diễn ra với dữ liệu thật trên Firestore, tự bỏ chọn và gắn nhãn "Đã có trên phần mềm".',
      'Nếu muốn đẩy lại toàn bộ để kiểm tra, bạn chỉ cần bỏ chọn ô lọc ở Extension hoặc bấm "Đẩy toàn bộ" trong hộp thoại xác nhận.',
    ],
    actionHref: '/admin/',
    actionLabel: 'Mở Cập nhật công việc',
    keywords: 'trung lap dong bo lai day sang icc workflow duplicate',
  },
  {
    id: 'faq-biz-flow',
    topic: 'business_led',
    topicLabel: 'Sự kiện DN & LED',
    question: 'Quy trình thẩm định, điều phối và hậu kiểm Sự kiện Doanh nghiệp hoạt động thế nào?',
    bullets: [
      'Doanh nghiệp nộp hồ sơ tại /su-kien/dang-ky/; hệ thống khóa tạm ô lịch và báo qua Chuông điều hành Admin.',
      'Cán bộ ICC kiểm tra các cờ tự động: nộp gấp (< 10 ngày làm việc), yêu cầu Ký 3 bên (Booth/Backdrop/thi công) và lịch sử vi phạm Điều 9.',
      'Sau khi duyệt / trình BGH, sự kiện diễn ra xong sẽ tự chuyển vào tab Hậu kiểm Điều 9 để nghiệm thu hoàn tất.',
    ],
    note: 'Khi Từ chối hoặc Hủy lịch cần nhập lý do công khai để đơn vị tự xem bằng SĐT tra cứu.',
    actionHref: '/admin/business/',
    actionLabel: 'Mở Sự kiện Doanh nghiệp',
    keywords: 'su kien doanh nghiep 10 ngay ky 3 ben dieu 9 hau kiem duyet',
  },
  {
    id: 'faq-led-spec',
    topic: 'business_led',
    topicLabel: 'Sự kiện DN & LED',
    question: 'Thông số file chuẩn của Màn hình LED Nhà H và cách xử lý khi bị sai kích thước?',
    bullets: [
      'Kích thước tổng bắt buộc: 3328 × 832 px — chia làm MHL lớn (3328 × 768 px) phía trên và dải MHL nhỏ (3328 × 64 px) phía dưới.',
      'Mở link Google Drive đơn vị gửi trong chi tiết yêu cầu để kiểm tra kích thước, thời lượng và nội dung trước khi bấm Duyệt.',
      'Nếu chưa đạt chuẩn hoặc trùng khung giờ, chọn Yêu cầu chỉnh sửa / Từ chối kèm ghi chú rõ để đơn vị nộp lại.',
    ],
    actionHref: '/admin/led/',
    actionLabel: 'Mở Quản lý Màn hình LED',
    keywords: 'man hinh led nha h 3328 832 google drive trung khung gio',
  },
  {
    id: 'faq-photo-booking',
    topic: 'schedule_news',
    topicLabel: 'Nhiếp ảnh & Tin tức',
    question: 'Quy trình tiếp nhận & phân công Đặt lịch Chụp hình Sự kiện từ các Khoa / Viện qua Web?',
    bullets: [
      'Đơn vị gửi phiếu trực tuyến tại /chup-hinh/dang-ky/ trước tối thiểu 7 ngày (không cần nộp công văn giấy).',
      'Mở Đặt lịch chụp hình (/admin/photo-booking/) để kiểm tra cảnh báo trùng giờ, chọn nhiếp ảnh gia phụ trách và bấm Duyệt & Xếp lịch.',
      'Sau sự kiện, dán link Album Google Photos và bấm Đã chụp & Trả ảnh — hệ thống tự gửi email & hiển thị link trên trang Tra cứu công khai.',
    ],
    actionHref: '/admin/photo-booking/',
    actionLabel: 'Mở Đặt lịch chụp hình',
    keywords: 'dat lich chup hinh khoa vien 7 ngay album anh phan cong',
  },
  {
    id: 'faq-sched-photo',
    topic: 'schedule_news',
    topicLabel: 'Nhiếp ảnh & Tin tức',
    question: 'Làm sao đồng bộ lịch chụp hình và gắn đúng Album Google Photos vào sự kiện?',
    bullets: [
      'Trang Nhiếp ảnh Sự kiện tự tải lịch công tác ICC theo tuần và tự đối chiếu Album mới nhất từ Kho ảnh ICC.',
      'Nếu tiêu đề Album khác tên lịch, bấm nút "+ Gắn album ảnh" trên dòng sự kiện để chọn từ danh sách hoặc dán link https://photos.app.goo.gl/...',
      'Bấm "+ Báo cáo" ở từng dòng hoặc "Nạp hàng loạt" để đưa đầu việc sang Báo cáo tháng; dùng nút ".ics" nếu muốn đưa lịch lên Google Calendar.',
    ],
    actionHref: '/admin/schedule/',
    actionLabel: 'Mở Nhiếp ảnh Sự kiện',
    keywords: 'nhiep anh su kien album google photos ghep anh ics calendar',
  },
  {
    id: 'faq-news-sync',
    topic: 'schedule_news',
    topicLabel: 'Nhiếp ảnh & Tin tức',
    question: 'Cách thống kê Tin tức & Truyền thông IUH và đẩy vào Báo cáo tháng?',
    bullets: [
      'Chọn Tháng/Năm và nhóm chuyên mục (Tin tức / Tuyển sinh / Công đoàn...) để lọc toàn bộ bài đã đăng trên Cổng IUH.',
      'Đánh dấu các tin bài phụ trách rồi bấm Nạp vào Báo cáo hoặc Sao chép tóm tắt (có tùy chọn đính kèm lượt xem).',
      'Có thể mở Báo cáo & Thống kê chuyên biệt ngay từ tab thứ hai để xuất file Word/Excel.',
    ],
    actionHref: '/admin/news/',
    actionLabel: 'Mở Tin tức & Truyền thông',
    keywords: 'tin tuc truyen thong cong iuh luot xem bao cao excel',
  },
  {
    id: 'faq-personal-recurring',
    topic: 'personal_report',
    topicLabel: 'Công việc & Báo cáo',
    question: 'Sự khác nhau giữa Cập nhật công việc, Nhật ký và Việc định kỳ là gì?',
    bullets: [
      'Cập nhật công việc (/admin/): theo dõi việc Đang làm, Quá hạn và Hoàn thành trong tháng (hỗ trợ checklist bước con).',
      'Nhật ký công việc (/admin/journal/): bảng tra cứu nhanh lịch sử các việc đã hoàn thành theo tháng/năm để đối chiếu.',
      'Việc định kỳ (/admin/templates/): lưu các đầu việc lặp lại hàng tháng (kiểm kê, trực văn phòng, họp giao ban) để 1-Click nạp sang tháng mới.',
    ],
    actionHref: '/admin/templates/',
    actionLabel: 'Mở Việc định kỳ',
    keywords: 'cong viec ca nhan nhat ky viec dinh ky template checklist',
  },
  {
    id: 'faq-report-word',
    topic: 'personal_report',
    topicLabel: 'Công việc & Báo cáo',
    question: 'Quy trình 3 bước xuất Báo cáo tháng chuẩn ICC (.docx) ở Trung tâm Báo cáo?',
    bullets: [
      'Mở đúng phân hệ cần kết xuất trong nhóm "Trung tâm Báo cáo" (Cá nhân, Doanh nghiệp, LED, Nhiếp ảnh, Website, Công đoàn).',
      'Chọn Kỳ (Tháng/Năm), bấm Tùy chỉnh để chọn/ẩn đầu mục hoặc áp dụng tự động 5 nhóm công việc chuẩn ICC.',
      'Bấm Xuất Word (.docx) hoặc Xuất Excel / In A4; dữ liệu bố cục & ghi chú được lưu đồng bộ theo kỳ báo cáo.',
    ],
    note: 'Nếu trình duyệt chặn cửa sổ In A4, hãy cho phép Pop-up trên thanh địa chỉ.',
    actionHref: '/admin/report/personal/',
    actionLabel: 'Mở Báo cáo Cá nhân',
    keywords: 'bao cao thang word docx pdf in an tuy chinh icc',
  },
  {
    id: 'faq-security-data',
    topic: 'security_troubleshoot',
    topicLabel: 'Bảo mật & Lỗi thường gặp',
    question: 'Tài khoản truy cập Admin và Chrome Extension bảo mật dữ liệu nội bộ ra sao?',
    bullets: [
      'Toàn bộ khu vực /admin/ khóa theo cơ chế xác thực Firebase nội bộ ICC và phân tầng quyền riêng cho /system-admin/ (Google Allowlist).',
      'Chrome Extension không xin quyền cookies, tabs, history hay <all_urls>; chỉ chạy duy nhất trên icc.iuh.edu.vn/online/modules/lichcongtac/*.',
      'Dữ liệu truyền sang phần mềm qua URL Hash (#import_icc=...) nên không đi qua HTTP Header lên proxy trung gian.',
    ],
    actionHref: '/admin/dashboard/extension/',
    actionLabel: 'Xem Chi tiết Bảo mật Extension',
    keywords: 'bao mat an toan thong tin phan quyen firebase manifest cookies',
  },
  {
    id: 'faq-troubleshoot-blank',
    topic: 'security_troubleshoot',
    topicLabel: 'Bảo mật & Lỗi thường gặp',
    question: 'Trang trắng, dữ liệu tin tức/lịch chưa cập nhật hoặc vừa duyệt lịch không thấy bên cổng công khai?',
    bullets: [
      'Kiểm tra trạng thái mạng hoặc làm mới trang (Ctrl/Cmd + Shift + R) khi vừa cập nhật phiên bản mới.',
      'Tại /admin/dashboard/, bấm "Làm mới nguồn ngoài" để tải lại nguồn JSON tin tức/lịch tuần từ IUH.',
      'Kiểm tra mục "Nhật ký Luồng công việc" (/admin/dashboard/logs/) để xem lịch sử trạng thái hồ sơ vừa xử lý.',
    ],
    actionHref: '/admin/dashboard/logs/',
    actionLabel: 'Mở Nhật ký Luồng công việc',
    keywords: 'loi khong thay du lieu lam moi cache mang trang trang',
  },
];

function AdminHelpCenterContent() {
  const searchParams = useSearchParams();
  const initialTopicParam = (searchParams.get('topic') || 'all') as FaqTopicId;
  const validInitialTopic = TOPICS.some((t) => t.id === initialTopicParam) ? initialTopicParam : 'all';

  const [activeTopic, setActiveTopic] = useState<FaqTopicId>(validInitialTopic);
  const [searchTerm, setSearchTerm] = useState('');
  const [openIds, setOpenIds] = useState<Set<string>>(() => {
    if (validInitialTopic === 'all') return new Set();
    const first = FAQ_ITEMS.find((f) => f.topic === validInitialTopic);
    return first ? new Set([first.id]) : new Set();
  });
  const [hotline, setHotline] = useState(DEFAULT_EVENT_NOTIFICATION_CONFIG.hotlinePhone);
  const [email, setEmail] = useState(DEFAULT_EVENT_NOTIFICATION_CONFIG.hotlineEmail);
  const [copied, setCopied] = useState<'phone' | 'email' | null>(null);

  useEffect(() => {
    return subscribeSitePortalConfig((cfg) => {
      const phone = cfg.eventPortal?.hotlinePhone || cfg.footer?.phoneDisplay;
      const mail = cfg.eventPortal?.hotlineEmail || cfg.footer?.email;
      if (phone) setHotline(phone);
      if (mail) setEmail(mail);
    });
  }, []);

  const filteredFaqs = useMemo(() => {
    const kw = searchTerm.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      if (activeTopic !== 'all' && item.topic !== activeTopic) return false;
      if (!kw) return true;
      const haystack = `${item.question} ${item.bullets.join(' ')} ${item.note || ''} ${item.keywords} ${item.topicLabel}`.toLowerCase();
      return haystack.includes(kw);
    });
  }, [searchTerm, activeTopic]);

  const toggleItem = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopy = async (text: string, type: 'phone' | 'email') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(type);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const renderInlineVisual = (faqId: string) => {
    if (faqId === 'faq-biz-flow') {
      return (
        <div className="help-inline-visual">
          <div className="help-flow-steps">
            <div className="help-flow-pill">
              <span className="help-flow-num">1</span>
              <span>Tiếp nhận DN</span>
            </div>
            <div className="help-flow-pill">
              <span className="help-flow-num">2</span>
              <span>Cờ 10 ngày / 3 bên</span>
            </div>
            <div className="help-flow-pill">
              <span className="help-flow-num">3</span>
              <span>Duyệt &amp; Khóa ô</span>
            </div>
            <div className="help-flow-pill">
              <span className="help-flow-num">4</span>
              <span>Hậu kiểm Điều 9</span>
            </div>
          </div>
        </div>
      );
    }
    if (faqId === 'faq-led-spec') {
      return (
        <div className="help-inline-visual">
          <div className="help-led-spec">
            <div className="help-led-main">Vùng trên · MHL Lớn: 3328 &times; 768 px</div>
            <div className="help-led-sub">Dải chân · MHL Nhỏ: 3328 &times; 64 px (Tổng 3328 &times; 832 px)</div>
          </div>
        </div>
      );
    }
    if (faqId === 'faq-ext-dedupe') {
      return (
        <div className="help-inline-visual">
          <div className="help-dedupe-box">
            <div className="help-dedupe-row is-skip">
              <span>☐ Lịch tuần đã có trên phần mềm</span>
              <span className="biz-badge is-gray">Tự bỏ qua</span>
            </div>
            <div className="help-dedupe-row is-new">
              <span>☑ Sự kiện mới phát sinh trong tuần</span>
              <span className="biz-badge is-info">Nạp báo cáo</span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="biz-wrap">
      <header className="biz-header biz-header-title-hide">
        <div className="biz-title-group">
          <h1>Trung tâm Trợ giúp &amp; FAQ Admin</h1>
        </div>
      </header>

      <section className="biz-panel">
        <div className="biz-panel-body">
          {/* Danh sách FAQ Accordion */}
          <div className="help-section-heading">
            <div>
              <h2>Câu hỏi thường gặp (FAQ)</h2>
              <span style={{ fontSize: 12, color: '#64748b' }}>
                Bấm vào từng câu hỏi để xem hướng dẫn ngắn gọn (2–3 bước)
              </span>
            </div>
            <input
              type="search"
              className="biz-input help-inline-search"
              placeholder="Tìm nhanh câu hỏi..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Tìm kiếm câu hỏi thường gặp"
            />
          </div>

          <div className="biz-tabs" style={{ marginBottom: 12 }}>
            {TOPICS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`biz-tab ${activeTopic === t.id ? 'active' : ''}`}
                onClick={() => setActiveTopic(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {filteredFaqs.length === 0 ? (
            <div className="help-empty">
              Không tìm thấy nội dung phù hợp với từ khóa &ldquo;{searchTerm}&rdquo;.
            </div>
          ) : (
            <div className="help-faq-list">
              {filteredFaqs.map((item) => {
                const isOpen = openIds.has(item.id);
                return (
                  <article key={item.id} className={`help-faq-card ${isOpen ? 'is-open' : ''}`}>
                    <button
                      type="button"
                      className="help-faq-trigger"
                      aria-expanded={isOpen}
                      onClick={() => toggleItem(item.id)}
                    >
                      <div className="help-faq-qwrap">
                        <span className="biz-badge is-info">{item.topicLabel}</span>
                        <span className="help-faq-q">{item.question}</span>
                      </div>
                      <svg
                        className="help-faq-chevron"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>

                    {isOpen && (
                      <div className="help-faq-body">
                        <ul className="help-faq-bullets">
                          {item.bullets.map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                        </ul>
                        {renderInlineVisual(item.id)}
                        {item.note && (
                          <div className="help-faq-note">
                            <strong>Lưu ý:</strong> {item.note}
                          </div>
                        )}
                        <div className="help-faq-foot">
                          <Link
                            href={item.actionHref}
                            className="biz-btn"
                            style={{ textDecoration: 'none', padding: '5px 12px', fontSize: 12 }}
                          >
                            {item.actionLabel} &rarr;
                          </Link>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {/* Thanh liên hệ kỹ thuật sống từ Firestore config */}
          <div className="help-support-bar">
            <div className="help-support-info">
              <strong>Hỗ trợ Kỹ thuật &amp; Điều phối ICC (Dữ liệu cấu hình trực tiếp)</strong>
              <span>
                Hotline: <b>{hotline}</b> &bull; Email: <b>{email}</b>
              </span>
            </div>
            <div className="help-support-actions">
              <button type="button" className="biz-btn" onClick={() => handleCopy(hotline, 'phone')}>
                {copied === 'phone' ? 'Đã chép SĐT' : 'Sao chép Hotline'}
              </button>
              <button type="button" className="biz-btn" onClick={() => handleCopy(email, 'email')}>
                {copied === 'email' ? 'Đã chép Email' : 'Sao chép Email'}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function AdminHelpCenterPage() {
  return (
    <Suspense
      fallback={
        <div className="biz-wrap">
          <div style={{ padding: 24, fontSize: 13, color: '#64748b' }}>
            Đang tải Trung tâm Trợ giúp &amp; FAQ...
          </div>
        </div>
      }
    >
      <AdminHelpCenterContent />
    </Suspense>
  );
}
