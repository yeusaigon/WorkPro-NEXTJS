'use client';

import './settings.css';
import { onAuthStateChanged } from 'firebase/auth';
import { getDocs, collection, writeBatch } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import { DEFAULT_EVENT_NOTIFICATION_CONFIG } from '@/lib/event-booking-constants';
import {
  getEventNotificationConfig,
  saveEventNotificationConfig,
  sendTestEmailViaConfig,
} from '@/lib/event-email-service';
import type { EventNotificationConfig } from '@/lib/event-booking-types';

const tabs = [
  { key: 'emailjs', label: 'Thông báo EmailJS', icon: MailIcon },
  { key: 'extension', label: 'Tiện ích Chrome', icon: PuzzleIcon },
  { key: 'data', label: 'Quản lý Dữ liệu', icon: DatabaseIcon },
  { key: 'overview', label: 'Tổng quan', icon: ClockIcon },
  { key: 'contact', label: 'Liên hệ', icon: MailIcon },
  { key: 'roadmap', label: 'Lộ trình', icon: RocketIcon },
];

function PuzzleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19.439 7.85c-.049-.322.059-.648.289-.878l1.568-1.568a1.5 1.5 0 0 0-2.121-2.121l-1.568 1.568a1.002 1.002 0 0 1-.878.29c-.993-.145-2.09.42-2.4 1.442l-.33 1.09a1 1 0 0 1-.95.717H11a1 1 0 0 1-.95-.717l-.33-1.09C9.4 5.56 8.303 4.995 7.31 5.14c-.322.049-.648-.059-.878-.289L4.864 3.283a1.5 1.5 0 0 0-2.121 2.121l1.568 1.568c.23.23.338.556.29.878-.146.993.42 2.09 1.441 2.4l1.09.33a1 1 0 0 1 .718.95V13a1 1 0 0 1-.718.95l-1.09.33c-1.022.31-1.587 1.407-1.441 2.4.048.322-.06.648-.29.878l-1.568 1.568a1.5 1.5 0 0 0 2.121 2.121l1.568-1.568c.23-.23.556-.338.878-.29.993.146 2.09-.419 2.4-1.441l.33-1.09a1 1 0 0 1 .95-.718H13a1 1 0 0 1 .95.718l.33 1.09c.31 1.022 1.407 1.587 2.4 1.441.322-.048.648.06.878.29l1.568 1.568a1.5 1.5 0 0 0 2.121-2.121l-1.568-1.568a1.002 1.002 0 0 1-.29-.878c.146-.993-.419-2.09-1.441-2.4l-1.09-.33a1 1 0 0 1-.718-.95V11a1 1 0 0 1 .718-.95l1.09-.33c1.022-.31 1.587-1.407 1.441-2.4Z" />
    </svg>
  );
}

function DatabaseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
      <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 6v6l4 2" />
      <circle cx="12" cy="12" r="10" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m22 4-10 7.5L2 4" />
    </svg>
  );
}

function RocketIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 15c-2.5 0-4.5 2-4.5 4.5 0 0 2-1.5 4.5-1.5s4.5 1.5 4.5 1.5c0-2.5-2-4.5-4.5-4.5z" />
      <path d="M18 9c0-3.3-2.7-6-6-6S6 5.7 6 9c0 3 2 7 6 10 4-3 6-7 6-10z" />
      <circle cx="12" cy="9" r="2" />
    </svg>
  );
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState('emailjs');
  const [user, setUser] = useState<any>(null);

  // EmailJS & Event notification config state
  const [eventConfig, setEventConfig] = useState<EventNotificationConfig>(
    DEFAULT_EVENT_NOTIFICATION_CONFIG
  );
  const [recipientEmailsText, setRecipientEmailsText] = useState('');
  const [savingEmailCfg, setSavingEmailCfg] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);

  // Danger Zone / Reset states
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [confirmDeleteText, setConfirmDeleteText] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const auth = useMemo(() => getFirebaseAuth(), []);
  const db = useMemo(() => getFirebaseDb(), []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser && !currentUser.isAnonymous ? currentUser : null);
    });
    getEventNotificationConfig().then((cfg) => {
      setEventConfig(cfg);
      setRecipientEmailsText((cfg.recipientEmails || []).join(', '));
    });
    return () => unsub();
  }, [auth]);

  const handleSaveEmailConfig = async () => {
    setSavingEmailCfg(true);
    try {
      const parsedEmails = recipientEmailsText
        .split(/[\n,;]+/)
        .map((e) => e.trim())
        .filter(Boolean);
      const nextCfg: EventNotificationConfig = {
        ...eventConfig,
        recipientEmails: parsedEmails,
      };
      await saveEventNotificationConfig(nextCfg, user?.displayName || user?.email || 'Admin ICC');
      setEventConfig(nextCfg);
      showToast('Đã lưu cấu hình EmailJS & Quy chế Sự kiện doanh nghiệp thành công!');
    } catch (err) {
      showToast(
        err instanceof Error
          ? `Không thể lưu lên Firestore (${err.message}). Kiểm tra lại Firestore Rules.`
          : 'Lỗi khi lưu cấu hình EmailJS.'
      );
    } finally {
      setSavingEmailCfg(false);
    }
  };

  const handleTestEmailJs = async () => {
    setTestingEmail(true);
    try {
      const parsedEmails = recipientEmailsText
        .split(/[\n,;]+/)
        .map((e) => e.trim())
        .filter(Boolean);
      const res = await sendTestEmailViaConfig(
        { ...eventConfig, recipientEmails: parsedEmails },
        parsedEmails[0] || ''
      );
      showToast(res.message);
    } finally {
      setTestingEmail(false);
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleResetAllData = async () => {
    if (!user) return;
    if (confirmDeleteText.trim() !== 'XÓA TẤT CẢ') {
      showToast('Vui lòng nhập chính xác chữ "XÓA TẤT CẢ" để xác nhận.');
      return;
    }

    setIsResetting(true);
    try {
      const tasksCol = collection(db, 'users', user.uid, 'tasks');
      const snaps = await getDocs(tasksCol);
      const batch = writeBatch(db);

      snaps.docs.forEach((d) => {
        batch.delete(d.ref);
      });

      await batch.commit();

      setResetModalOpen(false);
      setConfirmDeleteText('');
      showToast('Đã xóa toàn bộ dữ liệu thành công. Hệ thống đã trống hoàn toàn!');
    } catch (err: any) {
      console.error('[Settings] Error resetting data:', err);
      showToast('Lỗi khi xóa dữ liệu.');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="settings-page">
      {/* Toast Notification */}
      {toastMessage && (
        <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 9999, background: '#0284c7', color: '#fff', padding: '10px 18px', borderRadius: 10, fontWeight: 700, boxShadow: '0 4px 14px rgba(2, 132, 199, 0.4)' }}>
          {toastMessage}
        </div>
      )}

      {/* Hero banner */}
      <div className="settings-hero">
        <div className="settings-hero-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
            <path d="M12 8.25A3.75 3.75 0 1 0 12 15.75A3.75 3.75 0 1 0 12 8.25Z" />
            <path d="M19 12a7.1 7.1 0 0 0-.06-.96l1.57-1.23-1.6-2.77-1.9.64a7 7 0 0 0-1.67-.96l-.3-1.98h-3.2l-.3 1.98a7 7 0 0 0-1.67.96l-1.9-.64-1.6 2.77 1.57 1.23A7.1 7.1 0 0 0 5 12c0 .33.02.65.06.96L3.5 14.19l1.6 2.77 1.9-.64c.5.38 1.06.69 1.67.96l.3 1.98h3.2l.3-1.98c.61-.27 1.17-.58 1.67-.96l1.9.64 1.6-2.77-1.57-1.23c.04-.31.06-.63.06-.96Z" />
          </svg>
        </div>
        <div className="settings-hero-text">
          <h1 className="settings-hero-title">Cài đặt hệ thống</h1>
          <p className="settings-hero-sub">
            Quản lý tài khoản, tải tiện ích mở rộng Chrome và quản trị cơ sở dữ liệu tác nghiệp ICC.
          </p>
        </div>
      </div>

      {/* Tab bar */}
      <div className="settings-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`settings-tab${activeTab === tab.key ? ' active' : ''}`}
            onClick={() => setActiveTab(tab.key)}
          >
            <tab.icon />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab panels */}
      <div className="settings-panels">
        {/* ═══ TAB 0: CẤU HÌNH EMAILJS & THÔNG BÁO SỰ KIỆN ═══ */}
        {activeTab === 'emailjs' && (
          <div className="settings-panel">
            <div className="settings-card">
              <div className="settings-card-head">
                <div style={{ width: 40, height: 40, borderRadius: 8, background: '#eff6ff', display: 'grid', placeItems: 'center', color: '#2563eb' }}>
                  <MailIcon />
                </div>
                <div>
                  <h3 className="settings-card-title">Cấu hình EmailJS — Thông báo Sự kiện Doanh nghiệp</h3>
                  <span style={{ fontSize: 13, color: '#64748b' }}>
                    Gửi email tự động cho Chuyên viên ICC và Doanh nghiệp khi có hồ sơ mới tại /su-kien/dang-ky/
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 600, color: '#0f172a', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={eventConfig.enabled}
                    onChange={(e) => setEventConfig({ ...eventConfig, enabled: e.target.checked })}
                  />
                  <span>Bật gửi thông báo qua EmailJS khi doanh nghiệp gửi hồ sơ đăng ký</span>
                </label>

                <div>
                  <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4, color: '#334155' }}>
                    Danh sách Email chuyên viên ICC nhận thông báo (phân cách bằng dấu phẩy)
                  </label>
                  <input
                    type="text"
                    className="input"
                    style={{ width: '100%' }}
                    placeholder="VD: icc@iuh.edu.vn, vietnam.tri@gmail.com"
                    value={recipientEmailsText}
                    onChange={(e) => setRecipientEmailsText(e.target.value)}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4, color: '#334155' }}>
                      EmailJS Service ID
                    </label>
                    <input
                      type="text"
                      className="input"
                      style={{ width: '100%' }}
                      placeholder="VD: service_xxxxxxx"
                      value={eventConfig.emailjsServiceId}
                      onChange={(e) => setEventConfig({ ...eventConfig, emailjsServiceId: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4, color: '#334155' }}>
                      EmailJS Public Key
                    </label>
                    <input
                      type="text"
                      className="input"
                      style={{ width: '100%' }}
                      placeholder="VD: user_xxxxxxxxxxxx"
                      value={eventConfig.emailjsPublicKey}
                      onChange={(e) => setEventConfig({ ...eventConfig, emailjsPublicKey: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4, color: '#334155' }}>
                      Template ID (Gửi Cán bộ ICC)
                    </label>
                    <input
                      type="text"
                      className="input"
                      style={{ width: '100%' }}
                      placeholder="VD: template_staff_xxxx"
                      value={eventConfig.emailjsTemplateStaffId}
                      onChange={(e) => setEventConfig({ ...eventConfig, emailjsTemplateStaffId: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4, color: '#334155' }}>
                      Template ID (Xác nhận Doanh nghiệp)
                    </label>
                    <input
                      type="text"
                      className="input"
                      style={{ width: '100%' }}
                      placeholder="VD: template_user_xxxx"
                      value={eventConfig.emailjsTemplateUserId}
                      onChange={(e) => setEventConfig({ ...eventConfig, emailjsTemplateUserId: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4, color: '#334155' }}>
                      Quy tắc 10 ngày làm việc (Điều 5 QĐ 919)
                    </label>
                    <select
                      className="input"
                      style={{ width: '100%' }}
                      value={eventConfig.tenDayRuleMode}
                      onChange={(e) =>
                        setEventConfig({
                          ...eventConfig,
                          tenDayRuleMode: e.target.value as 'advisory' | 'strict',
                        })
                      }
                    >
                      <option value="advisory">Cảnh báo &amp; gắn cờ nộp gấp (Cho phép nộp để ICC xét)</option>
                      <option value="strict">Chặn cứng trên cổng công khai nếu dưới 10 ngày làm việc</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4, color: '#334155' }}>
                      Hotline hỗ trợ hiển thị trên Form
                    </label>
                    <input
                      type="text"
                      className="input"
                      style={{ width: '100%' }}
                      value={eventConfig.hotlinePhone}
                      onChange={(e) => setEventConfig({ ...eventConfig, hotlinePhone: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ padding: 12, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 12, color: '#475569', lineHeight: 1.55 }}>
                  <strong>Biến Template EmailJS được tự động truyền:</strong>{' '}
                  <code>{'{{ref_code}}'}</code>, <code>{'{{company_name}}'}</code>, <code>{'{{event_title}}'}</code>,{' '}
                  <code>{'{{setup_format}}'}</code>, <code>{'{{locations}}'}</code>, <code>{'{{schedule_summary}}'}</code>,{' '}
                  <code>{'{{contact_name}}'}</code>, <code>{'{{contact_phone}}'}</code>, <code>{'{{contact_email}}'}</code>,{' '}
                  <code>{'{{program_content}}'}</code>, <code>{'{{construction_power}}'}</code>, <code>{'{{sampling_food}}'}</code>,{' '}
                  <code>{'{{rush_flag}}'}</code>, <code>{'{{to_email}}'}</code>, <code>{'{{admin_url}}'}</code>, <code>{'{{tracking_url}}'}</code>.
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={savingEmailCfg}
                    onClick={handleSaveEmailConfig}
                  >
                    {savingEmailCfg ? 'Đang lưu...' : 'Lưu cấu hình EmailJS'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={testingEmail}
                    onClick={handleTestEmailJs}
                  >
                    {testingEmail ? 'Đang gửi thử...' : 'Gửi Email kiểm thử'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ═══ TAB 1: TIỆN ÍCH CHROME EXTENSION ═══ */}
        {activeTab === 'extension' && (
          <div className="settings-panel">
            <div className="settings-card">
              <div className="settings-card-head">
                <div style={{ width: 40, height: 40, borderRadius: 10, background: '#eff6ff', display: 'grid', placeItems: 'center', color: '#0284c7' }}>
                  <PuzzleIcon />
                </div>
                <div>
                  <h3 className="settings-card-title">Tiện ích mở rộng Chrome: ICC WorkFlow Extension</h3>
                  <span style={{ fontSize: 13, color: '#64748b' }}>Phiên bản v1.0.0 — Dành riêng cho cổng thông tin icc.iuh.edu.vn</span>
                </div>
              </div>

              <p className="settings-card-desc">
                Tiện ích này sẽ tự động nhúng 2 nút bấm trực tiếp vào trang Lịch công tác của ICC: <b>"Đẩy sang ICC WorkFlow"</b> (nạp lịch 1-click vào báo cáo) và <b>"Xuất file Excel"</b> (tải file .csv chuẩn tiếng Việt UTF-8 BOM).
              </p>

              <div style={{ padding: '16px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
                <div>
                  <div style={{ fontWeight: 700, color: '#0f172a', fontSize: 14 }}>
                    Gói cài đặt tiện ích Chrome (File .zip)
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    Kích thước: 5.8 KB — Bao gồm manifest.json, content.js và icon
                  </div>
                </div>
                <a
                  href="/downloads/icc-workflow-extension.zip"
                  download="icc-workflow-extension.zip"
                  className="btn btn-primary"
                  style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 20px', fontWeight: 700 }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  Tải tiện ích về máy (.zip)
                </a>
              </div>

              <h4 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700, color: '#1e293b' }}>
                Hướng dẫn cài đặt vào trình duyệt Google Chrome (Chỉ mất 30 giây):
              </h4>

              <div className="settings-steps-list">
                <div className="settings-step-item">
                  <span className="settings-step-num">1</span>
                  <div className="settings-step-content">
                    Bấm nút màu xanh <b>"Tải tiện ích về máy (.zip)"</b> ở trên, sau đó giải nén file <code>icc-workflow-extension.zip</code> ra thư mục trên máy tính của bạn.
                  </div>
                </div>

                <div className="settings-step-item">
                  <span className="settings-step-num">2</span>
                  <div className="settings-step-content">
                    Trên Google Chrome, truy cập vào đường dẫn: <code>chrome://extensions</code> (hoặc bấm vào biểu tượng 3 chấm ở góc phải trình duyệt &gt; Tiện ích mở rộng &gt; Quản lý tiện ích mở rộng).
                  </div>
                </div>

                <div className="settings-step-item">
                  <span className="settings-step-num">3</span>
                  <div className="settings-step-content">
                    Bật công tắc <b>"Chế độ dành cho nhà phát triển" (Developer mode)</b> ở góc trên bên phải màn hình.
                  </div>
                </div>

                <div className="settings-step-item">
                  <span className="settings-step-num">4</span>
                  <div className="settings-step-content">
                    Nhấp nút <b>"Tải tiện ích đã giải nén" (Load unpacked)</b> ở góc trên bên trái, và chọn thư mục <code>icc-workflow-extension</code> vừa giải nén.
                  </div>
                </div>
              </div>

              <div style={{ padding: '12px 16px', background: '#ecfdf5', borderRadius: 10, border: '1px solid #a7f3d0', color: '#065f46', fontSize: 13 }}>
                <b>Kết quả:</b> Ngay khi bạn mở lại trang <code>https://icc.iuh.edu.vn/online/modules/lichcongtac/</code>, 2 nút bấm mới màu xanh sẽ xuất hiện trực tiếp ngay cạnh nút "Đăng ký lịch" để bạn sử dụng bất cứ lúc nào!
              </div>
            </div>
          </div>
        )}

        {/* ═══ TAB 2: QUẢN LÝ DỮ LIỆU & RESET HỆ THỐNG ═══ */}
        {activeTab === 'data' && (
          <div className="settings-panel">
            <div className="settings-danger-card">
              <h3 className="settings-danger-title">Vùng nguy hiểm: Xóa toàn bộ dữ liệu &amp; Đặt lại hệ thống</h3>
              <p className="settings-danger-desc">
                Hành động này sẽ xóa vĩnh viễn toàn bộ các công việc, nhật ký tác nghiệp và dữ liệu đã lưu trữ trong tài khoản của bạn. Sau khi xóa, hệ thống sẽ trở về trạng thái ban đầu trống hoàn toàn.
              </p>

              <button
                type="button"
                className="settings-btn-danger"
                onClick={() => {
                  setConfirmDeleteText('');
                  setResetModalOpen(true);
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 6h18" />
                  <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                  <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                  <line x1="10" y1="11" x2="10" y2="17" />
                  <line x1="14" y1="11" x2="14" y2="17" />
                </svg>
                Xóa tất cả dữ liệu &amp; Reset hệ thống
              </button>
            </div>
          </div>
        )}

        {/* ═══ TAB 3: TỔNG QUAN ═══ */}
        {activeTab === 'overview' && (
          <div className="settings-panel">
            <div className="settings-dev-notice">
              <div className="settings-dev-clock">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 6v6l4 2" />
                  <circle cx="12" cy="12" r="10" />
                </svg>
              </div>
              <div>
                <p className="settings-dev-text">
                  Hệ thống <strong>ICC WorkFlow</strong> phiên bản 2.0
                </p>
                <p className="settings-dev-sub">
                  Phát triển chuyên biệt cho Trung tâm Thông tin - Truyền thông (ICC) — Trường Đại học Công nghiệp TP.HCM (IUH).
                </p>
              </div>
            </div>

            <div className="settings-feature-grid">
              <div className="settings-feature-card">
                <div className="settings-feature-icon settings-fi-theme">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 2a10 10 0 0 1 0 20" />
                    <path d="M12 2C8 6 8 18 12 22" />
                  </svg>
                </div>
                <div className="settings-feature-body">
                  <span className="settings-feature-title">Giao diện</span>
                  <span className="settings-feature-desc">Phong cách Google Workspace, Less is more</span>
                </div>
                <span className="settings-badge settings-badge-ready">Sẵn sàng</span>
              </div>

              <div className="settings-feature-card">
                <div className="settings-feature-icon settings-fi-cat">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="7" height="7" rx="1" />
                    <rect x="14" y="3" width="7" height="7" rx="1" />
                    <rect x="3" y="14" width="7" height="7" rx="1" />
                    <rect x="14" y="14" width="7" height="7" rx="1" />
                  </svg>
                </div>
                <div className="settings-feature-body">
                  <span className="settings-feature-title">Khuôn chuẩn ICC</span>
                  <span className="settings-feature-desc">Phân loại 5 nhóm việc chuẩn Nghị định 30</span>
                </div>
                <span className="settings-badge settings-badge-ready">Sẵn sàng</span>
              </div>

              <div className="settings-feature-card">
                <div className="settings-feature-icon settings-fi-noti">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                </div>
                <div className="settings-feature-body">
                  <span className="settings-feature-title">Đồng bộ Lịch ICC</span>
                  <span className="settings-feature-desc">Trích xuất tự động qua Extension &amp; Clipboard</span>
                </div>
                <span className="settings-badge settings-badge-ready">Sẵn sàng</span>
              </div>
            </div>
          </div>
        )}

        {/* ═══ TAB 4: LIÊN HỆ ═══ */}
        {activeTab === 'contact' && (
          <div className="settings-panel">
            <div className="settings-contact-list">
              <a href="mailto:vietnam.tri@gmail.com" className="settings-contact-link">
                <div className="settings-cl-icon-wrap settings-cl-email">
                  <MailIcon />
                </div>
                <div className="settings-cl-body">
                  <span className="settings-cl-label">Email liên hệ</span>
                  <span className="settings-cl-value">vietnam.tri@gmail.com</span>
                  <span className="settings-cl-hint">Phan Minh Trí — Chuyên viên Truyền thông &amp; Media</span>
                </div>
                <svg className="settings-cl-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </a>

              <div className="settings-contact-link" style={{ cursor: 'default' }}>
                <div className="settings-cl-icon-wrap" style={{ background: '#eff6ff', color: '#1d4ed8' }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                </div>
                <div className="settings-cl-body">
                  <span className="settings-cl-label">Địa chỉ làm việc</span>
                  <span className="settings-cl-value" style={{ fontWeight: 700, color: '#0f172a' }}>
                    TRUNG TÂM THÔNG TIN – TRUYỀN THÔNG
                  </span>
                  <span className="settings-cl-hint" style={{ color: '#334155', marginTop: 2 }}>
                    Tầng 4, Tòa nhà T, Đại học Công nghiệp Thành phố Hồ Chí Minh
                  </span>
                  <span className="settings-cl-hint" style={{ color: '#64748b' }}>
                    Số 12 Nguyễn Văn Bảo, phường Hạnh Thông, Thành phố Hồ Chí Minh
                  </span>
                </div>
              </div>

              <a href="tel:02838940390" className="settings-contact-link">
                <div className="settings-cl-icon-wrap settings-cl-phone">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                  </svg>
                </div>
                <div className="settings-cl-body">
                  <span className="settings-cl-label">Điện thoại nội bộ</span>
                  <span className="settings-cl-value">(028) 38940 390 - Nội bộ 145</span>
                  <span className="settings-cl-hint">Trường ĐH Công nghiệp TP.HCM</span>
                </div>
                <svg className="settings-cl-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </a>
            </div>
          </div>
        )}

        {/* ═══ TAB 5: LỘ TRÌNH ═══ */}
        {activeTab === 'roadmap' && (
          <div className="settings-panel">
            <div className="settings-roadmap-timeline">
              <div className="settings-timeline-item done">
                <div className="settings-timeline-dot" />
                <div className="settings-timeline-content">
                  <span className="settings-timeline-phase">v1.0 — Đã hoàn thành</span>
                  <h3 className="settings-timeline-title">Quản lý tác nghiệp &amp; Báo cáo tháng</h3>
                  <p className="settings-timeline-desc">Xuất văn bản A4 chuẩn Nghị định 30/2020/NĐ-CP và khuôn mẫu ICC.</p>
                </div>
              </div>

              <div className="settings-timeline-item done">
                <div className="settings-timeline-dot" />
                <div className="settings-timeline-content">
                  <span className="settings-timeline-phase">v2.0 — Đã hoàn thành</span>
                  <h3 className="settings-timeline-title">Đồng bộ Lịch tác nghiệp &amp; Extension</h3>
                  <p className="settings-timeline-desc">Tự động nhận diện 50 tuần Google Sheet, tiện ích mở rộng Chrome và nạp lịch ICC Online.</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ═══ MODAL XÁC NHẬN XÓA TOÀN BỘ DỮ LIỆU ═══ */}
      {resetModalOpen && (
        <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && !isResetting && setResetModalOpen(false)}>
          <div className="dialog-card" style={{ maxWidth: 480, border: '2px solid #ef4444' }}>
            <div className="dialog-head">
              <h3 className="dialog-title" style={{ color: '#b91c1c' }}>Xác nhận xóa toàn bộ dữ liệu?</h3>
              <button type="button" className="btn btn-secondary" disabled={isResetting} onClick={() => setResetModalOpen(false)}>
                Đóng
              </button>
            </div>

            <div style={{ fontSize: 14, color: '#334155', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ padding: 12, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, color: '#991b1b', fontSize: 13 }}>
                <b>CẢNH BÁO:</b> Hành động này sẽ xóa vĩnh viễn toàn bộ công việc, nhật ký và báo cáo đã lưu. Dữ liệu sau khi xóa sẽ <b>KHÔNG THỂ PHỤC HỒI</b>.
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 13, color: '#0f172a' }}>
                  Vui lòng gõ chữ <b>XÓA TẤT CẢ</b> vào ô dưới đây để xác nhận:
                </label>
                <input
                  type="text"
                  className="input"
                  placeholder="Gõ XÓA TẤT CẢ"
                  value={confirmDeleteText}
                  onChange={(e) => setConfirmDeleteText(e.target.value)}
                  style={{ width: '100%', borderColor: '#fca5a5' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={isResetting}
                  onClick={() => setResetModalOpen(false)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="settings-btn-danger"
                  disabled={isResetting || confirmDeleteText.trim() !== 'XÓA TẤT CẢ'}
                  onClick={handleResetAllData}
                >
                  {isResetting ? 'Đang xóa...' : 'Xác nhận xóa vĩnh viễn'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
