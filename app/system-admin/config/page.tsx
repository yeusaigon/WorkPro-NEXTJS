'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getFirebaseAuth } from '@/lib/firebase';
import {
  DEFAULT_EVENT_NOTIFICATION_CONFIG,
  EVENT_LOCATIONS,
} from '@/lib/event-booking-constants';
import {
  getEventNotificationConfig,
  saveEventNotificationConfig,
  sendTestEmailViaConfig,
} from '@/lib/event-email-service';
import type { EventNotificationConfig } from '@/lib/event-booking-types';
import {
  DEFAULT_SITE_PORTAL_CONFIG,
  getSitePortalConfig,
  saveSitePortalConfig,
  type PortalNoticeLevel,
  type SitePortalConfig,
} from '@/lib/site-config-service';
import type { SheetWeekInfo } from '@/lib/schedule-parser';
import { useAppNotify } from '@/app/components/AppNotificationProvider';

type ConfigTab = 'portal' | 'sources' | 'event' | 'led' | 'photo';

export default function SystemAdminConfigPage() {
  const appNotify = useAppNotify();
  const [activeTab, setActiveTab] = useState<ConfigTab>('portal');

  const [eventConfig, setEventConfig] = useState<EventNotificationConfig>(
    DEFAULT_EVENT_NOTIFICATION_CONFIG
  );
  const [recipientEmailsText, setRecipientEmailsText] = useState('');

  const [portalConfig, setPortalConfig] = useState<SitePortalConfig>(DEFAULT_SITE_PORTAL_CONFIG);
  const [ledEmailsText, setLedEmailsText] = useState('');
  const [ledRulesText, setLedRulesText] = useState(
    DEFAULT_SITE_PORTAL_CONFIG.ledPortal.mandatoryRules.join('\n')
  );
  const [photoEmailsText, setPhotoEmailsText] = useState('');
  const [photoRulesText, setPhotoRulesText] = useState(
    DEFAULT_SITE_PORTAL_CONFIG.photoPortal.mandatoryRules.join('\n')
  );

  // Add extra Google Sheet week row helper
  const [newWeekNum, setNewWeekNum] = useState('');
  const [newWeekGid, setNewWeekGid] = useState('');
  const [newWeekStart, setNewWeekStart] = useState('');
  const [newWeekEnd, setNewWeekEnd] = useState('');
  const [newWeekName, setNewWeekName] = useState('');

  // Add footer link helper
  const [newFooterLabel, setNewFooterLabel] = useState('');
  const [newFooterHref, setNewFooterHref] = useState('');

  const [saving, setSaving] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getEventNotificationConfig(), getSitePortalConfig(true)])
      .then(([evCfg, siteCfg]) => {
        if (!active) return;
        setEventConfig(evCfg);
        setRecipientEmailsText((evCfg.recipientEmails || []).join(', '));
        setPortalConfig(siteCfg);
        setLedEmailsText((siteCfg.ledPortal.ledNotifyEmails || []).join(', '));
        setLedRulesText((siteCfg.ledPortal.mandatoryRules || []).join('\n'));
        setPhotoEmailsText((siteCfg.photoPortal?.photoNotifyEmails || []).join(', '));
        setPhotoRulesText(
          (siteCfg.photoPortal?.mandatoryRules || DEFAULT_SITE_PORTAL_CONFIG.photoPortal.mandatoryRules).join('\n')
        );
        setConfigLoaded(true);
      })
      .catch(() => {
        if (active) setConfigLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const parseEmails = (raw: string) =>
    raw
      .split(/[\n,;]+/)
      .map((e) => e.trim())
      .filter(Boolean);

  const handleSaveAll = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      const currentUser = getFirebaseAuth().currentUser;
      const actor = currentUser?.displayName || currentUser?.email || 'Super Admin ICC';

      const nextEventCfg: EventNotificationConfig = {
        ...eventConfig,
        recipientEmails: parseEmails(recipientEmailsText),
      };

      const nextRules = ledRulesText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      const nextPhotoRules = photoRulesText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      const nextPortalCfg: SitePortalConfig = {
        ...portalConfig,
        eventPortal: {
          ...portalConfig.eventPortal,
          hotlinePhone: nextEventCfg.hotlinePhone,
          hotlineEmail: nextEventCfg.hotlineEmail,
          tenDayRuleMode: nextEventCfg.tenDayRuleMode,
        },
        ledPortal: {
          ...portalConfig.ledPortal,
          mandatoryRules:
            nextRules.length > 0
              ? nextRules
              : DEFAULT_SITE_PORTAL_CONFIG.ledPortal.mandatoryRules,
          ledNotifyEmails: parseEmails(ledEmailsText),
        },
        photoPortal: {
          ...portalConfig.photoPortal,
          mandatoryRules:
            nextPhotoRules.length > 0
              ? nextPhotoRules
              : DEFAULT_SITE_PORTAL_CONFIG.photoPortal.mandatoryRules,
          photoNotifyEmails: parseEmails(photoEmailsText),
        },
      };

      const [savedPortal] = await Promise.all([
        saveSitePortalConfig(nextPortalCfg, actor),
        saveEventNotificationConfig(nextEventCfg, actor),
      ]);

      setEventConfig(nextEventCfg);
      setPortalConfig(savedPortal);
      appNotify.toast.success(
        'Đã lưu toàn bộ Cấu hình Hệ thống & Cổng Công khai lên Firestore.'
      );
    } catch (err) {
      appNotify.toast.error(
        err instanceof Error
          ? `Không thể lưu lên Firestore (${err.message}). Kiểm tra Firestore Rules.`
          : 'Lỗi khi lưu cấu hình hệ thống.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async () => {
    setTestingEmail(true);
    try {
      const emails = parseEmails(recipientEmailsText);
      const res = await sendTestEmailViaConfig(
        { ...eventConfig, recipientEmails: emails },
        emails[0] || ''
      );
      if (res.ok) {
        appNotify.toast.success(res.message);
      } else {
        appNotify.toast.warn(res.message);
      }
    } finally {
      setTestingEmail(false);
    }
  };

  const handleAddExtraWeek = () => {
    const gid = newWeekGid.trim();
    const week = Number(newWeekNum);
    const startDate = newWeekStart.trim();
    const endDate = newWeekEnd.trim();
    if (!gid || !Number.isFinite(week) || week <= 0 || !startDate || !endDate) {
      appNotify.toast.warn('Vui lòng nhập đủ Số tuần, GID, Ngày bắt đầu (DD/MM) và Kết thúc (DD/MM).');
      return;
    }
    const label = newWeekName.trim() || `Tuần ${String(week).padStart(2, '0')} (${startDate}-${endDate})`;
    const item: SheetWeekInfo = { gid, name: label, week, startDate, endDate };
    setPortalConfig((prev) => ({
      ...prev,
      dataSources: {
        ...prev.dataSources,
        extraSheetWeeks: [item, ...prev.dataSources.extraSheetWeeks.filter((w) => w.gid !== gid)],
      },
    }));
    setNewWeekNum('');
    setNewWeekGid('');
    setNewWeekStart('');
    setNewWeekEnd('');
    setNewWeekName('');
    appNotify.toast.info(`Đã thêm ${label}. Bấm "Lưu toàn bộ Cấu hình" để áp dụng.`);
  };

  const handleToggleLocationLock = (locId: string) => {
    setPortalConfig((prev) => {
      const exists = prev.eventPortal.disabledLocationIds.includes(locId);
      const next = exists
        ? prev.eventPortal.disabledLocationIds.filter((id) => id !== locId)
        : [...prev.eventPortal.disabledLocationIds, locId];
      return {
        ...prev,
        eventPortal: { ...prev.eventPortal, disabledLocationIds: next },
      };
    });
  };

  const handleAddFooterLink = () => {
    const label = newFooterLabel.trim();
    const href = newFooterHref.trim();
    if (!label || !href) {
      appNotify.toast.warn('Nhập cả Nhãn hiển thị và Đường dẫn URL.');
      return;
    }
    setPortalConfig((prev) => ({
      ...prev,
      footer: {
        ...prev.footer,
        links: [...prev.footer.links, { label, href }],
      },
    }));
    setNewFooterLabel('');
    setNewFooterHref('');
  };

  return (
    <div className="sa-wrap">
      <header className="sa-header">
        <div className="sa-title-group">
          <h1>Cấu hình Hệ thống &amp; Cổng Công khai</h1>
          <span className="sa-pill">icc_event_config</span>
        </div>
        <div className="sa-header-actions">
          <Link href="/system-admin/units/" className="sa-btn">
            Danh mục Khoa / Viện
          </Link>
          <button
            type="button"
            className="sa-btn sa-btn-primary"
            onClick={() => handleSaveAll()}
            disabled={saving || !configLoaded}
          >
            {saving ? 'Đang lưu...' : 'Lưu toàn bộ Cấu hình'}
          </button>
        </div>
      </header>

      <div className="sa-tabs" role="tablist" aria-label="Nhóm cấu hình hệ thống">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'portal'}
          className={`sa-tab-btn${activeTab === 'portal' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('portal')}
        >
          1. Trang chủ, Tin chạy &amp; Footer
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sources'}
          className={`sa-tab-btn${activeTab === 'sources' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('sources')}
        >
          2. Google Sheet &amp; Nguồn dữ liệu
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'event'}
          className={`sa-tab-btn${activeTab === 'event' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('event')}
        >
          3. Sự kiện DN &amp; EmailJS
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'led'}
          className={`sa-tab-btn${activeTab === 'led' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('led')}
        >
          4. Màn hình LED Nhà H
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'photo'}
          className={`sa-tab-btn${activeTab === 'photo' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('photo')}
        >
          5. Chụp hình Sự kiện
        </button>
      </div>

      <form onSubmit={handleSaveAll} className="sa-wrap">
        {activeTab === 'portal' && (
          <>
            <section className="sa-card">
              <div className="sa-card-head">
                <div>
                  <h2 className="sa-card-title">Banner Thông báo toàn cổng &amp; Thanh điều hướng</h2>
                  <p className="sa-card-desc">
                    Hiển thị thông báo khẩn/bảo trì hoặc bật tắt thanh tin mới IUH trên mọi trang công khai.
                  </p>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={portalConfig.general.portalNoticeEnabled}
                    onChange={(e) =>
                      setPortalConfig((p) => ({
                        ...p,
                        general: { ...p.general, portalNoticeEnabled: e.target.checked },
                      }))
                    }
                  />
                  <span>Bật Banner thông báo toàn cổng</span>
                </label>
              </div>
              <div className="sa-card-body">
                <div className="sa-form-grid">
                  <div className="sa-field">
                    <label className="sa-label">Mức độ thông báo</label>
                    <select
                      className="sa-input"
                      value={portalConfig.general.portalNoticeLevel}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          general: {
                            ...p.general,
                            portalNoticeLevel: e.target.value as PortalNoticeLevel,
                          },
                        }))
                      }
                    >
                      <option value="info">Thông tin chung (Xanh Navy)</option>
                      <option value="warn">Cảnh báo / Bảo trì (Vàng)</option>
                      <option value="danger">Khẩn cấp / Ngưng tiếp nhận (Đỏ)</option>
                    </select>
                  </div>
                  <div className="sa-field">
                    <label className="sa-label">Đường dẫn đính kèm (tùy chọn)</label>
                    <input
                      type="text"
                      className="sa-input"
                      value={portalConfig.general.portalNoticeLink}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          general: { ...p.general, portalNoticeLink: e.target.value },
                        }))
                      }
                      placeholder="/su-kien/ hoặc https://..."
                    />
                  </div>
                  <div className="sa-field is-full">
                    <label className="sa-label">Nội dung Banner thông báo</label>
                    <input
                      type="text"
                      className="sa-input"
                      value={portalConfig.general.portalNoticeText}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          general: { ...p.general, portalNoticeText: e.target.value },
                        }))
                      }
                      placeholder="VD: Hệ thống bảo trì định kỳ từ 22:00 đến 23:00 hôm nay..."
                    />
                  </div>

                  <div className="sa-field is-full">
                    <div className="sa-chip-grid">
                      <label className={`sa-chip-check${portalConfig.general.enableEventMenu ? ' is-active' : ''}`}>
                        <input
                          type="checkbox"
                          checked={portalConfig.general.enableEventMenu}
                          onChange={(e) =>
                            setPortalConfig((p) => ({
                              ...p,
                              general: { ...p.general, enableEventMenu: e.target.checked },
                            }))
                          }
                        />
                        <span>Hiển thị menu Mặt bằng sự kiện</span>
                      </label>
                      <label className={`sa-chip-check${portalConfig.general.enableLedMenu ? ' is-active' : ''}`}>
                        <input
                          type="checkbox"
                          checked={portalConfig.general.enableLedMenu}
                          onChange={(e) =>
                            setPortalConfig((p) => ({
                              ...p,
                              general: { ...p.general, enableLedMenu: e.target.checked },
                            }))
                          }
                        />
                        <span>Hiển thị menu Màn hình LED</span>
                      </label>
                      <label className={`sa-chip-check${portalConfig.general.enablePhotoMenu !== false ? ' is-active' : ''}`}>
                        <input
                          type="checkbox"
                          checked={portalConfig.general.enablePhotoMenu !== false}
                          onChange={(e) =>
                            setPortalConfig((p) => ({
                              ...p,
                              general: { ...p.general, enablePhotoMenu: e.target.checked },
                            }))
                          }
                        />
                        <span>Hiển thị menu Chụp hình sự kiện</span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="sa-card">
              <div className="sa-card-head">
                <div>
                  <h2 className="sa-card-title">Trang chủ · Hero Banner &amp; Các khối nội dung</h2>
                  <p className="sa-card-desc">
                    Thay đổi tiêu đề, ảnh nền, nút hành động CTA và ẩn/hiện từng khối trên `/`.
                  </p>
                </div>
              </div>
              <div className="sa-card-body">
                <div className="sa-form-grid">
                  <div className="sa-field">
                    <label className="sa-label">Tiêu đề Hero Trang chủ</label>
                    <input
                      type="text"
                      className="sa-input"
                      value={portalConfig.home.heroTitle}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          home: { ...p.home, heroTitle: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="sa-field">
                    <label className="sa-label">Ảnh nền Hero (URL hoặc /brand/...)</label>
                    <input
                      type="text"
                      className="sa-input sa-mono"
                      value={portalConfig.home.heroBgUrl}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          home: { ...p.home, heroBgUrl: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="sa-field is-full">
                    <label className="sa-label">Mô tả ngắn dưới tiêu đề Hero</label>
                    <input
                      type="text"
                      className="sa-input"
                      value={portalConfig.home.heroDesc}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          home: { ...p.home, heroDesc: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="sa-field">
                    <label className="sa-label">Nút CTA chính (Nhãn / Link)</label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <input
                        type="text"
                        className="sa-input"
                        value={portalConfig.home.heroPrimaryBtnLabel}
                        onChange={(e) =>
                          setPortalConfig((p) => ({
                            ...p,
                            home: { ...p.home, heroPrimaryBtnLabel: e.target.value },
                          }))
                        }
                      />
                      <input
                        type="text"
                        className="sa-input sa-mono"
                        value={portalConfig.home.heroPrimaryBtnHref}
                        onChange={(e) =>
                          setPortalConfig((p) => ({
                            ...p,
                            home: { ...p.home, heroPrimaryBtnHref: e.target.value },
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div className="sa-field">
                    <label className="sa-label">Nút CTA phụ (Nhãn / Link)</label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <input
                        type="text"
                        className="sa-input"
                        value={portalConfig.home.heroSecondaryBtnLabel}
                        onChange={(e) =>
                          setPortalConfig((p) => ({
                            ...p,
                            home: { ...p.home, heroSecondaryBtnLabel: e.target.value },
                          }))
                        }
                      />
                      <input
                        type="text"
                        className="sa-input sa-mono"
                        value={portalConfig.home.heroSecondaryBtnHref}
                        onChange={(e) =>
                          setPortalConfig((p) => ({
                            ...p,
                            home: { ...p.home, heroSecondaryBtnHref: e.target.value },
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div className="sa-field">
                    <label className="sa-label">Số lịch mặt bằng hiển thị tối đa</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      className="sa-input"
                      value={portalConfig.home.homeUpcomingSpacesLimit}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          home: {
                            ...p.home,
                            homeUpcomingSpacesLimit: Number(e.target.value) || 5,
                          },
                        }))
                      }
                    />
                  </div>

                  <div className="sa-field is-full">
                    <div className="sa-chip-grid">
                      <label className={`sa-chip-check${portalConfig.home.showTodaySection ? ' is-active' : ''}`}>
                        <input
                          type="checkbox"
                          checked={portalConfig.home.showTodaySection}
                          onChange={(e) =>
                            setPortalConfig((p) => ({
                              ...p,
                              home: { ...p.home, showTodaySection: e.target.checked },
                            }))
                          }
                        />
                        <span>Hiển thị khối Sự kiện hôm nay</span>
                      </label>
                      <label className={`sa-chip-check${portalConfig.home.showSpacesSection ? ' is-active' : ''}`}>
                        <input
                          type="checkbox"
                          checked={portalConfig.home.showSpacesSection}
                          onChange={(e) =>
                            setPortalConfig((p) => ({
                              ...p,
                              home: { ...p.home, showSpacesSection: e.target.checked },
                            }))
                          }
                        />
                        <span>Hiển thị khối Lịch mặt bằng sắp tới</span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="sa-card">
              <div className="sa-card-head">
                <div>
                  <h2 className="sa-card-title">Chân trang chung (PublicFooter)</h2>
                  <p className="sa-card-desc">Địa chỉ, số điện thoại, email liên hệ và danh sách liên kết ở cuối tất cả các trang công khai.</p>
                </div>
              </div>
              <div className="sa-card-body">
                <div className="sa-form-grid">
                  <div className="sa-field">
                    <label className="sa-label">Tên Trường / Cơ quan chủ quản</label>
                    <input
                      type="text"
                      className="sa-input"
                      value={portalConfig.footer.universityName}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          footer: { ...p.footer, universityName: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="sa-field">
                    <label className="sa-label">Tên Đơn vị vận hành</label>
                    <input
                      type="text"
                      className="sa-input"
                      value={portalConfig.footer.unitName}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          footer: { ...p.footer, unitName: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="sa-field is-full">
                    <label className="sa-label">Địa chỉ liên hệ</label>
                    <input
                      type="text"
                      className="sa-input"
                      value={portalConfig.footer.address}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          footer: { ...p.footer, address: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="sa-field">
                    <label className="sa-label">Số điện thoại hiển thị</label>
                    <input
                      type="text"
                      className="sa-input"
                      value={portalConfig.footer.phoneDisplay}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          footer: {
                            ...p.footer,
                            phoneDisplay: e.target.value,
                            phoneHref: e.target.value.replace(/[^\d+]/g, '').slice(0, 14) || p.footer.phoneHref,
                          },
                        }))
                      }
                    />
                  </div>
                  <div className="sa-field">
                    <label className="sa-label">Email chân trang</label>
                    <input
                      type="email"
                      className="sa-input"
                      value={portalConfig.footer.email}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          footer: { ...p.footer, email: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="sa-field is-full">
                    <label className="sa-label">Liên kết cột phải Chân trang</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {portalConfig.footer.links.map((lk, idx) => (
                        <div key={`${lk.href}_${idx}`} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <input
                            type="text"
                            className="sa-input"
                            style={{ maxWidth: 220 }}
                            value={lk.label}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPortalConfig((p) => ({
                                ...p,
                                footer: {
                                  ...p.footer,
                                  links: p.footer.links.map((item, i) =>
                                    i === idx ? { ...item, label: val } : item
                                  ),
                                },
                              }));
                            }}
                          />
                          <input
                            type="url"
                            className="sa-input sa-mono"
                            value={lk.href}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPortalConfig((p) => ({
                                ...p,
                                footer: {
                                  ...p.footer,
                                  links: p.footer.links.map((item, i) =>
                                    i === idx ? { ...item, href: val } : item
                                  ),
                                },
                              }));
                            }}
                          />
                          <button
                            type="button"
                            className="sa-btn sa-btn-sm sa-btn-danger"
                            onClick={() =>
                              setPortalConfig((p) => ({
                                ...p,
                                footer: {
                                  ...p.footer,
                                  links: p.footer.links.filter((_, i) => i !== idx),
                                },
                              }))
                            }
                          >
                            Xóa
                          </button>
                        </div>
                      ))}
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                        <input
                          type="text"
                          className="sa-input"
                          style={{ maxWidth: 220 }}
                          placeholder="Nhãn link mới..."
                          value={newFooterLabel}
                          onChange={(e) => setNewFooterLabel(e.target.value)}
                        />
                        <input
                          type="url"
                          className="sa-input sa-mono"
                          style={{ flex: 1, minWidth: 200 }}
                          placeholder="https://..."
                          value={newFooterHref}
                          onChange={(e) => setNewFooterHref(e.target.value)}
                        />
                        <button type="button" className="sa-btn" onClick={handleAddFooterLink}>
                          + Thêm link
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === 'sources' && (
          <section className="sa-card">
            <div className="sa-card-head">
              <div>
                <h2 className="sa-card-title">Google Sheet Lịch công tác &amp; Nguồn dữ liệu Live</h2>
                <p className="sa-card-desc">
                  Cập nhật ID Google Sheet mới khi sang năm học hoặc bổ sung tuần mới mà không cần sửa code.
                </p>
              </div>
            </div>
            <div className="sa-card-body">
              <div className="sa-form-grid">
                <div className="sa-field is-full">
                  <label className="sa-label">Google Sheet ID (Lịch công tác &amp; Nhiếp ảnh ICC)</label>
                  <input
                    type="text"
                    className="sa-input sa-mono"
                    value={portalConfig.dataSources.scheduleSheetId}
                    onChange={(e) =>
                      setPortalConfig((p) => ({
                        ...p,
                        dataSources: { ...p.dataSources, scheduleSheetId: e.target.value },
                      }))
                    }
                  />
                  <span className="sa-help">
                    Áp dụng cho mục &quot;Sự kiện hôm nay&quot; trên Trang chủ, trang Nhiếp ảnh `/admin/schedule/` và Báo cáo ảnh.
                  </span>
                </div>
                <div className="sa-field">
                  <label className="sa-label">WordPress Photo API URL</label>
                  <input
                    type="url"
                    className="sa-input sa-mono"
                    value={portalConfig.dataSources.wpPhotoApiUrl}
                    onChange={(e) =>
                      setPortalConfig((p) => ({
                        ...p,
                        dataSources: { ...p.dataSources, wpPhotoApiUrl: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="sa-field">
                  <label className="sa-label">GitHub Raw Data Base URL</label>
                  <input
                    type="url"
                    className="sa-input sa-mono"
                    value={portalConfig.dataSources.githubRawBaseUrl}
                    onChange={(e) =>
                      setPortalConfig((p) => ({
                        ...p,
                        dataSources: { ...p.dataSources, githubRawBaseUrl: e.target.value },
                      }))
                    }
                  />
                </div>

                <div className="sa-field is-full">
                  <span className="sa-label">
                    Danh sách Tuần Google Sheet bổ sung ({portalConfig.dataSources.extraSheetWeeks.length} tuần ưu tiên)
                  </span>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                    <input
                      type="number"
                      className="sa-input"
                      style={{ width: 90 }}
                      placeholder="Tuần"
                      value={newWeekNum}
                      onChange={(e) => setNewWeekNum(e.target.value)}
                    />
                    <input
                      type="text"
                      className="sa-input sa-mono"
                      style={{ width: 145 }}
                      placeholder="GID tab Sheet"
                      value={newWeekGid}
                      onChange={(e) => setNewWeekGid(e.target.value)}
                    />
                    <input
                      type="text"
                      className="sa-input"
                      style={{ width: 105 }}
                      placeholder="Bắt đầu DD/MM"
                      value={newWeekStart}
                      onChange={(e) => setNewWeekStart(e.target.value)}
                    />
                    <input
                      type="text"
                      className="sa-input"
                      style={{ width: 105 }}
                      placeholder="Kết thúc DD/MM"
                      value={newWeekEnd}
                      onChange={(e) => setNewWeekEnd(e.target.value)}
                    />
                    <input
                      type="text"
                      className="sa-input"
                      style={{ flex: 1, minWidth: 160 }}
                      placeholder="Tên hiển thị (tùy chọn)"
                      value={newWeekName}
                      onChange={(e) => setNewWeekName(e.target.value)}
                    />
                    <button type="button" className="sa-btn" onClick={handleAddExtraWeek}>
                      + Thêm tuần
                    </button>
                  </div>

                  {portalConfig.dataSources.extraSheetWeeks.length > 0 && (
                    <div className="sa-table-wrap" style={{ marginTop: 8, border: '1px solid #e2e8f0', borderRadius: 6 }}>
                      <table className="sa-table">
                        <thead>
                          <tr>
                            <th>Tuần</th>
                            <th>GID</th>
                            <th>Khoảng ngày</th>
                            <th>Xóa</th>
                          </tr>
                        </thead>
                        <tbody>
                          {portalConfig.dataSources.extraSheetWeeks.map((w) => (
                            <tr key={w.gid}>
                              <td style={{ fontWeight: 600 }}>{w.name}</td>
                              <td className="sa-mono">{w.gid}</td>
                              <td>
                                {w.startDate} – {w.endDate}
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="sa-btn sa-btn-sm sa-btn-danger"
                                  onClick={() =>
                                    setPortalConfig((p) => ({
                                      ...p,
                                      dataSources: {
                                        ...p.dataSources,
                                        extraSheetWeeks: p.dataSources.extraSheetWeeks.filter(
                                          (item) => item.gid !== w.gid
                                        ),
                                      },
                                    }))
                                  }
                                >
                                  Xóa
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {activeTab === 'event' && (
          <>
            <section className="sa-card">
              <div className="sa-card-head">
                <div>
                  <h2 className="sa-card-title">Trạng thái Cổng, Quy chế &amp; Mặt bằng Sự kiện</h2>
                  <p className="sa-card-desc">
                    Điều khiển nhận đơn tại `/su-kien/dang-ky/`, tài liệu hướng dẫn và khóa tạm từng vị trí sân trường.
                  </p>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={portalConfig.eventPortal.registrationOpen}
                    onChange={(e) =>
                      setPortalConfig((p) => ({
                        ...p,
                        eventPortal: { ...p.eventPortal, registrationOpen: e.target.checked },
                      }))
                    }
                  />
                  <span>Mở tiếp nhận đăng ký Sự kiện</span>
                </label>
              </div>
              <div className="sa-card-body">
                <div className="sa-form-grid">
                  {!portalConfig.eventPortal.registrationOpen && (
                    <div className="sa-field is-full">
                      <label className="sa-label">Thông báo khi tạm đóng cổng đăng ký Sự kiện</label>
                      <input
                        type="text"
                        className="sa-input"
                        value={portalConfig.eventPortal.closedNotice}
                        onChange={(e) =>
                          setPortalConfig((p) => ({
                            ...p,
                            eventPortal: { ...p.eventPortal, closedNotice: e.target.value },
                          }))
                        }
                      />
                    </div>
                  )}

                  <div className="sa-field">
                    <label htmlFor="sa-hotline-phone" className="sa-label">
                      Số Hotline Điều phối ICC
                    </label>
                    <input
                      id="sa-hotline-phone"
                      type="text"
                      className="sa-input"
                      value={eventConfig.hotlinePhone || ''}
                      onChange={(e) =>
                        setEventConfig((prev) => ({ ...prev, hotlinePhone: e.target.value }))
                      }
                    />
                  </div>
                  <div className="sa-field">
                    <label htmlFor="sa-hotline-email" className="sa-label">
                      Email Liên hệ ICC
                    </label>
                    <input
                      id="sa-hotline-email"
                      type="email"
                      className="sa-input"
                      value={eventConfig.hotlineEmail || ''}
                      onChange={(e) =>
                        setEventConfig((prev) => ({ ...prev, hotlineEmail: e.target.value }))
                      }
                    />
                  </div>

                  <div className="sa-field">
                    <label className="sa-label">Link PDF Quy chế / QĐ 919</label>
                    <input
                      type="url"
                      className="sa-input sa-mono"
                      value={portalConfig.eventPortal.regulationPdfUrl}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          eventPortal: { ...p.eventPortal, regulationPdfUrl: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="sa-field">
                    <label className="sa-label">Link Google Drive Kho Biểu mẫu</label>
                    <input
                      type="url"
                      className="sa-input sa-mono"
                      value={portalConfig.eventPortal.driveFolderUrl}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          eventPortal: { ...p.eventPortal, driveFolderUrl: e.target.value },
                        }))
                      }
                    />
                  </div>

                  <div className="sa-field">
                    <label className="sa-label">Số ngày làm việc tối thiểu (Quy định nộp hồ sơ)</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      className="sa-input"
                      value={portalConfig.eventPortal.minWorkingDays}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          eventPortal: {
                            ...p.eventPortal,
                            minWorkingDays: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                    />
                  </div>
                  <div className="sa-field">
                    <label className="sa-label">Giờ mặc định trên phiếu đăng ký</label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <input
                        type="time"
                        className="sa-input"
                        value={portalConfig.eventPortal.defaultTimeStart}
                        onChange={(e) =>
                          setPortalConfig((p) => ({
                            ...p,
                            eventPortal: { ...p.eventPortal, defaultTimeStart: e.target.value },
                          }))
                        }
                      />
                      <input
                        type="time"
                        className="sa-input"
                        value={portalConfig.eventPortal.defaultTimeEnd}
                        onChange={(e) =>
                          setPortalConfig((p) => ({
                            ...p,
                            eventPortal: { ...p.eventPortal, defaultTimeEnd: e.target.value },
                          }))
                        }
                      />
                    </div>
                  </div>

                  <div className="sa-field is-full">
                    <span className="sa-label">Chế độ kiểm tra thời hạn 10 ngày làm việc</span>
                    <div className="sa-radio-grid">
                      <label
                        className={`sa-radio-option ${
                          eventConfig.tenDayRuleMode !== 'strict' ? 'is-selected' : ''
                        }`}
                      >
                        <input
                          type="radio"
                          name="tenDayRuleMode"
                          value="advisory"
                          checked={eventConfig.tenDayRuleMode !== 'strict'}
                          onChange={() =>
                            setEventConfig((prev) => ({ ...prev, tenDayRuleMode: 'advisory' }))
                          }
                        />
                        <div>
                          <div className="sa-radio-title">Cảnh báo mềm (Khuyến nghị)</div>
                          <div className="sa-radio-desc">
                            Nhắc nhở nếu dưới ngưỡng ngày làm việc nhưng vẫn cho gửi hồ sơ gấp.
                          </div>
                        </div>
                      </label>

                      <label
                        className={`sa-radio-option ${
                          eventConfig.tenDayRuleMode === 'strict' ? 'is-selected' : ''
                        }`}
                      >
                        <input
                          type="radio"
                          name="tenDayRuleMode"
                          value="strict"
                          checked={eventConfig.tenDayRuleMode === 'strict'}
                          onChange={() =>
                            setEventConfig((prev) => ({ ...prev, tenDayRuleMode: 'strict' }))
                          }
                        />
                        <div>
                          <div className="sa-radio-title">Chặn nghiêm ngặt (Strict)</div>
                          <div className="sa-radio-desc">
                            Không cho nộp hồ sơ nếu dưới ngưỡng ngày làm việc quy định.
                          </div>
                        </div>
                      </label>
                    </div>
                  </div>

                  <div className="sa-field is-full">
                    <span className="sa-label">
                      Tạm khóa từng vị trí mặt bằng (tick vào ô để tạm ngưng cho đăng ký vị trí đó)
                    </span>
                    <div className="sa-chip-grid">
                      {EVENT_LOCATIONS.map((loc) => {
                        const locked = portalConfig.eventPortal.disabledLocationIds.includes(loc.id);
                        return (
                          <label
                            key={loc.id}
                            className={`sa-chip-check${locked ? ' is-active' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={locked}
                              onChange={() => handleToggleLocationLock(loc.id)}
                            />
                            <span>
                              {loc.cluster} · {loc.name}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="sa-card">
              <div className="sa-card-head">
                <div>
                  <h2 className="sa-card-title">Cấu hình EmailJS Gửi thông báo Tự động</h2>
                  <p className="sa-card-desc">
                    Kích hoạt gửi email khi có hồ sơ đăng ký sự kiện doanh nghiệp mới cần điều phối.
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button
                    type="button"
                    className="sa-btn"
                    onClick={handleTestEmail}
                    disabled={testingEmail || !configLoaded}
                  >
                    {testingEmail ? 'Đang gửi thử...' : 'Gửi Email Test'}
                  </button>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={eventConfig.enabled}
                      onChange={(e) =>
                        setEventConfig((prev) => ({ ...prev, enabled: e.target.checked }))
                      }
                    />
                    <span>Bật gửi email</span>
                  </label>
                </div>
              </div>
              <div className="sa-card-body">
                <div className="sa-form-grid">
                  <div className="sa-field">
                    <label htmlFor="sa-service-id" className="sa-label">
                      EmailJS Service ID
                    </label>
                    <input
                      id="sa-service-id"
                      type="text"
                      className="sa-input sa-mono"
                      value={eventConfig.emailjsServiceId || ''}
                      onChange={(e) =>
                        setEventConfig((prev) => ({ ...prev, emailjsServiceId: e.target.value }))
                      }
                      placeholder="service_xxxxxxx"
                    />
                  </div>
                  <div className="sa-field">
                    <label htmlFor="sa-template-staff" className="sa-label">
                      Template ID gửi Chuyên viên ICC
                    </label>
                    <input
                      id="sa-template-staff"
                      type="text"
                      className="sa-input sa-mono"
                      value={eventConfig.emailjsTemplateStaffId || ''}
                      onChange={(e) =>
                        setEventConfig((prev) => ({
                          ...prev,
                          emailjsTemplateStaffId: e.target.value,
                        }))
                      }
                      placeholder="template_xxxxxxx"
                    />
                  </div>
                  <div className="sa-field">
                    <label htmlFor="sa-template-user" className="sa-label">
                      Template ID phản hồi Đơn vị đăng ký
                    </label>
                    <input
                      id="sa-template-user"
                      type="text"
                      className="sa-input sa-mono"
                      value={eventConfig.emailjsTemplateUserId || ''}
                      onChange={(e) =>
                        setEventConfig((prev) => ({
                          ...prev,
                          emailjsTemplateUserId: e.target.value,
                        }))
                      }
                      placeholder="template_xxxxxxx"
                    />
                  </div>
                  <div className="sa-field">
                    <label htmlFor="sa-public-key" className="sa-label">
                      EmailJS Public Key
                    </label>
                    <input
                      id="sa-public-key"
                      type="text"
                      className="sa-input sa-mono"
                      value={eventConfig.emailjsPublicKey || ''}
                      onChange={(e) =>
                        setEventConfig((prev) => ({ ...prev, emailjsPublicKey: e.target.value }))
                      }
                      placeholder="Public key từ tài khoản EmailJS"
                    />
                  </div>
                  <div className="sa-field is-full">
                    <label htmlFor="sa-recipients" className="sa-label">
                      Danh sách Email nhận thông báo
                    </label>
                    <textarea
                      id="sa-recipients"
                      className="sa-textarea"
                      value={recipientEmailsText}
                      onChange={(e) => setRecipientEmailsText(e.target.value)}
                      placeholder="Nhập các địa chỉ email, phân cách bằng dấu phẩy hoặc xuống dòng"
                    />
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === 'led' && (
          <section className="sa-card">
            <div className="sa-card-head">
              <div>
                <h2 className="sa-card-title">Cổng Màn hình LED Nhà H</h2>
                <p className="sa-card-desc">
                  Quản lý trạng thái nhận đơn `/led-nha-h/dang-ky/`, thông số kỹ thuật hiển thị và quy định bắt buộc.
                </p>
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={portalConfig.ledPortal.registrationOpen}
                  onChange={(e) =>
                    setPortalConfig((p) => ({
                      ...p,
                      ledPortal: { ...p.ledPortal, registrationOpen: e.target.checked },
                    }))
                  }
                />
                <span>Mở tiếp nhận đăng ký LED</span>
              </label>
            </div>
            <div className="sa-card-body">
              <div className="sa-form-grid">
                {!portalConfig.ledPortal.registrationOpen && (
                  <div className="sa-field is-full">
                    <label className="sa-label">Thông báo khi tạm đóng cổng đăng ký LED</label>
                    <input
                      type="text"
                      className="sa-input"
                      value={portalConfig.ledPortal.closedNotice}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          ledPortal: { ...p.ledPortal, closedNotice: e.target.value },
                        }))
                      }
                    />
                  </div>
                )}

                <div className="sa-field">
                  <label className="sa-label">Tên màn hình LED</label>
                  <input
                    type="text"
                    className="sa-input"
                    value={portalConfig.ledPortal.screenTitle}
                    onChange={(e) =>
                      setPortalConfig((p) => ({
                        ...p,
                        ledPortal: { ...p.ledPortal, screenTitle: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="sa-field">
                  <label className="sa-label">Giờ trình chiếu mặc định trên phiếu</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <input
                      type="time"
                      className="sa-input"
                      value={portalConfig.ledPortal.defaultTimeStart}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          ledPortal: { ...p.ledPortal, defaultTimeStart: e.target.value },
                        }))
                      }
                    />
                    <input
                      type="time"
                      className="sa-input"
                      value={portalConfig.ledPortal.defaultTimeEnd}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          ledPortal: { ...p.ledPortal, defaultTimeEnd: e.target.value },
                        }))
                      }
                    />
                  </div>
                </div>
                <div className="sa-field">
                  <label className="sa-label">Định dạng Video khuyến nghị</label>
                  <input
                    type="text"
                    className="sa-input"
                    value={portalConfig.ledPortal.videoFormatHint}
                    onChange={(e) =>
                      setPortalConfig((p) => ({
                        ...p,
                        ledPortal: { ...p.ledPortal, videoFormatHint: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="sa-field">
                  <label className="sa-label">Định dạng Ảnh tĩnh khuyến nghị</label>
                  <input
                    type="text"
                    className="sa-input"
                    value={portalConfig.ledPortal.imageFormatHint}
                    onChange={(e) =>
                      setPortalConfig((p) => ({
                        ...p,
                        ledPortal: { ...p.ledPortal, imageFormatHint: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="sa-field is-full">
                  <label className="sa-label">Quy định bắt buộc đối với đơn vị gửi file (mỗi dòng 1 ý)</label>
                  <textarea
                    className="sa-textarea"
                    style={{ minHeight: 110 }}
                    value={ledRulesText}
                    onChange={(e) => setLedRulesText(e.target.value)}
                  />
                </div>
                <div className="sa-field is-full">
                  <label className="sa-label">Email nhận thông báo lịch LED nội bộ</label>
                  <input
                    type="text"
                    className="sa-input"
                    value={ledEmailsText}
                    onChange={(e) => setLedEmailsText(e.target.value)}
                    placeholder="Nhập các email, phân cách bằng dấu phẩy"
                  />
                </div>
              </div>
            </div>
          </section>
        )}

        {activeTab === 'photo' && (
          <section className="sa-card">
            <div className="sa-card-head">
              <div>
                <h2 className="sa-card-title">Cổng Đăng ký Chụp hình Sự kiện Trực tuyến</h2>
                <p className="sa-card-desc">
                  Quản lý trạng thái tiếp nhận `/chup-hinh/dang-ky/`, quy định đặt trước tối thiểu (mặc định 7 ngày) và email nhận thông báo.
                </p>
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={portalConfig.photoPortal.registrationOpen}
                  onChange={(e) =>
                    setPortalConfig((p) => ({
                      ...p,
                      photoPortal: { ...p.photoPortal, registrationOpen: e.target.checked },
                    }))
                  }
                />
                <span>Mở tiếp nhận đặt lịch chụp hình</span>
              </label>
            </div>
            <div className="sa-card-body">
              <div className="sa-form-grid">
                {!portalConfig.photoPortal.registrationOpen && (
                  <div className="sa-field is-full">
                    <label className="sa-label">Thông báo khi tạm đóng cổng đặt lịch chụp hình</label>
                    <input
                      type="text"
                      className="sa-input"
                      value={portalConfig.photoPortal.closedNotice}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          photoPortal: { ...p.photoPortal, closedNotice: e.target.value },
                        }))
                      }
                    />
                  </div>
                )}

                <div className="sa-field">
                  <label className="sa-label">Số ngày đặt trước tối thiểu</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    className="sa-input"
                    value={portalConfig.photoPortal.minAdvanceDays}
                    onChange={(e) =>
                      setPortalConfig((p) => ({
                        ...p,
                        photoPortal: {
                          ...p.photoPortal,
                          minAdvanceDays: Math.max(0, Number(e.target.value) || 0),
                        },
                      }))
                    }
                  />
                </div>
                <div className="sa-field">
                  <label className="sa-label">Giờ chụp mặc định trên phiếu</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <input
                      type="time"
                      className="sa-input"
                      value={portalConfig.photoPortal.defaultTimeStart}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          photoPortal: { ...p.photoPortal, defaultTimeStart: e.target.value },
                        }))
                      }
                    />
                    <input
                      type="time"
                      className="sa-input"
                      value={portalConfig.photoPortal.defaultTimeEnd}
                      onChange={(e) =>
                        setPortalConfig((p) => ({
                          ...p,
                          photoPortal: { ...p.photoPortal, defaultTimeEnd: e.target.value },
                        }))
                      }
                    />
                  </div>
                </div>
                <div className="sa-field is-full">
                  <label className="sa-label">Quy định phối hợp chụp hình (mỗi dòng 1 ý)</label>
                  <textarea
                    className="sa-textarea"
                    style={{ minHeight: 110 }}
                    value={photoRulesText}
                    onChange={(e) => setPhotoRulesText(e.target.value)}
                  />
                </div>
                <div className="sa-field is-full">
                  <label className="sa-label">Email nhận thông báo khi Khoa/Viện đặt lịch chụp hình</label>
                  <input
                    type="text"
                    className="sa-input"
                    value={photoEmailsText}
                    onChange={(e) => setPhotoEmailsText(e.target.value)}
                    placeholder="Nhập các email, phân cách bằng dấu phẩy (nếu để trống sẽ dùng danh sách mặc định)"
                  />
                </div>
              </div>
            </div>
          </section>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button
            type="submit"
            className="sa-btn sa-btn-primary"
            disabled={saving || !configLoaded}
          >
            {saving ? 'Đang lưu...' : 'Lưu toàn bộ Cấu hình Hệ thống'}
          </button>
        </div>
      </form>
    </div>
  );
}
