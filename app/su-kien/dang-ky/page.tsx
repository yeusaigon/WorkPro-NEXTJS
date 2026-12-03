'use client';

import '../su-kien.css';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import MathCaptcha, { type MathCaptchaRef } from '@/app/components/MathCaptcha';
import RevealSection from '@/app/components/RevealSection';
import PublicHeader from '@/app/components/PublicHeader';
import PublicFooter from '@/app/components/PublicFooter';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import {
  DEFAULT_EVENT_NOTIFICATION_CONFIG,
  EVENT_LOCATIONS,
  ICC_EVENT_DRIVE_FOLDER_URL,
  ICC_REGULATION_PDF_URL,
  SETUP_FORMAT_LABELS,
  STATUS_LABELS,
  countWorkingDaysBetween,
  expandDatesBetween,
  formatDisplayDate,
  formatWeekdayVi,
  getLocationName,
  getTodayIso,
} from '@/lib/event-booking-constants';
import {
  checkClientSubmitRateLimit,
  createEventRegistration,
  detectConflictsAgainstList,
  findLiveConflictsForSlots,
  subscribePublicEventSlotsWithFallback,
} from '@/lib/event-booking-service';
import {
  getEventNotificationConfig,
  sendEventRegistrationEmails,
} from '@/lib/event-email-service';
import type {
  EventEquipmentItem,
  EventNotificationConfig,
  EventOrganizerType,
  EventPersonnelItem,
  EventPublicSlotRecord,
  EventSetupFormat,
  EventSpaceCategory,
  EventTimeSlot,
  SlotConflict,
} from '@/lib/event-booking-types';

const DRAFT_STORAGE_KEY = 'icc_event_registration_draft_v1';

function RegistrationFormContent() {
  const searchParams = useSearchParams();
  const todayIso = getTodayIso();
  const prefillDate = searchParams.get('date') || '';
  const prefillLoc = searchParams.get('loc') || '';

  const [config, setConfig] = useState<EventNotificationConfig>(DEFAULT_EVENT_NOTIFICATION_CONFIG);
  const [existingSlots, setExistingSlots] = useState<EventPublicSlotRecord[]>([]);

  // 1. Đơn vị & người phụ trách
  const [organizerType, setOrganizerType] = useState<EventOrganizerType>('business');
  const [companyName, setCompanyName] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [taxCode, setTaxCode] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactTitle, setContactTitle] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [supervisorName, setSupervisorName] = useState('');
  const [supervisorCccd, setSupervisorCccd] = useState('');
  const [supervisorPhone, setSupervisorPhone] = useState('');
  const [representativePermanentAddress, setRepresentativePermanentAddress] = useState('');

  // 2. Mặt bằng & thời gian
  const [spaceCategory, setSpaceCategory] = useState<EventSpaceCategory>(() => {
    const matched = EVENT_LOCATIONS.find((l) => l.id === prefillLoc);
    return matched ? matched.spaceCategory : 'ban_booth';
  });
  const [setupFormat, setSetupFormat] = useState<EventSetupFormat>('ban_12x20');
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>(() =>
    prefillLoc ? [prefillLoc] : []
  );

  const [timeMode, setTimeMode] = useState<'single' | 'range' | 'custom'>('single');
  const [singleDate, setSingleDate] = useState(prefillDate >= todayIso ? prefillDate : '');
  const [rangeStartDate, setRangeStartDate] = useState('');
  const [rangeEndDate, setRangeEndDate] = useState('');
  const [rangeFilter, setRangeFilter] = useState<'all' | 'weekdays' | 'weekends'>('weekdays');
  const [customDatesInput, setCustomDatesInput] = useState('');

  const [prepStart, setPrepStart] = useState('06:30');
  const [timeStart, setTimeStart] = useState('07:30');
  const [timeEnd, setTimeEnd] = useState('17:00');
  const [teardownEnd, setTeardownEnd] = useState('18:30');

  // 3. Nội dung, quy mô, an toàn & nhân sự
  const [eventTitle, setEventTitle] = useState('');
  const [programContent, setProgramContent] = useState('');
  const [areaSize, setAreaSize] = useState('01 khu vực bàn 1,2 x 2m');
  const [staffMale, setStaffMale] = useState(0);
  const [staffFemale, setStaffFemale] = useState(0);
  const [needsConstructionOrPower, setNeedsConstructionOrPower] = useState(false);
  const [hasSamplingFood, setHasSamplingFood] = useState(false);
  const [samplingDetails, setSamplingDetails] = useState('');
  const [hasCommunicationPlan, setHasCommunicationPlan] = useState(false);
  const [communicationDetails, setCommunicationDetails] = useState('');
  const [notes, setNotes] = useState('');

  const [staffList, setStaffList] = useState<EventPersonnelItem[]>([
    { fullName: '', cccd: '', role: 'Nhân sự phụ trách', dutyNote: '' },
  ]);
  const [equipmentList, setEquipmentList] = useState<EventEquipmentItem[]>([]);

  // Anti-spam & xác nhận
  const [agreedRules, setAgreedRules] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const captchaRef = useRef<MathCaptchaRef>(null);

  // UI states
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [submittedPhone, setSubmittedPhone] = useState('');
  const [emailStatusMsg, setEmailStatusMsg] = useState<string | null>(null);
  const appNotify = useAppNotify();

  useEffect(() => {
    getEventNotificationConfig().then(setConfig).catch(() => undefined);

    const unsub = subscribePublicEventSlotsWithFallback((items) => {
      setExistingSlots(items);
    });

    // Khôi phục nháp (bất đồng bộ nhẹ tránh cascading render)
    const draftTimer = setTimeout(() => {
      try {
        const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
        if (raw) {
          const d = JSON.parse(raw);
          if (d.companyName) setCompanyName(d.companyName);
          if (d.companyAddress) setCompanyAddress(d.companyAddress);
          if (d.taxCode) setTaxCode(d.taxCode);
          if (d.contactName) setContactName(d.contactName);
          if (d.contactTitle) setContactTitle(d.contactTitle);
          if (d.contactPhone) setContactPhone(d.contactPhone);
          if (d.contactEmail) setContactEmail(d.contactEmail);
          if (d.eventTitle) setEventTitle(d.eventTitle);
          if (d.programContent) setProgramContent(d.programContent);
        }
      } catch {
        // ignore
      }
    }, 0);

    return () => {
      clearTimeout(draftTimer);
      unsub();
    };
  }, []);

  useEffect(() => {
    if (submittedRef) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({
            companyName,
            companyAddress,
            taxCode,
            contactName,
            contactTitle,
            contactPhone,
            contactEmail,
            eventTitle,
            programContent,
          })
        );
      } catch {
        // ignore
      }
    }, 500);
    return () => clearTimeout(t);
  }, [
    companyName,
    companyAddress,
    taxCode,
    contactName,
    contactTitle,
    contactPhone,
    contactEmail,
    eventTitle,
    programContent,
    submittedRef,
  ]);

  const computedTimeSlots = useMemo<EventTimeSlot[]>(() => {
    let dates: string[] = [];
    if (timeMode === 'single') {
      if (singleDate) dates = [singleDate];
    } else if (timeMode === 'range') {
      dates = expandDatesBetween(rangeStartDate, rangeEndDate, rangeFilter, 45);
    } else {
      dates = Array.from(
        new Set(
          customDatesInput
            .split(/[\n,;]+/)
            .map((s) => s.trim())
            .map((s) => {
              const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
              if (m) return `${m[3]}-${m[2]}-${m[1]}`;
              if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
              return '';
            })
            .filter(Boolean)
        )
      ).sort();
    }

    return dates.map((d) => ({
      date: d,
      prepStart: prepStart || timeStart,
      timeStart,
      timeEnd,
      teardownEnd: teardownEnd || timeEnd,
    }));
  }, [
    timeMode,
    singleDate,
    rangeStartDate,
    rangeEndDate,
    rangeFilter,
    customDatesInput,
    prepStart,
    timeStart,
    timeEnd,
    teardownEnd,
  ]);

  const localConflicts = useMemo<SlotConflict[]>(() => {
    if (selectedLocationIds.length === 0 || computedTimeSlots.length === 0) return [];
    return detectConflictsAgainstList(existingSlots, selectedLocationIds, computedTimeSlots);
  }, [existingSlots, selectedLocationIds, computedTimeSlots]);

  const workingDaysLead = useMemo(() => {
    if (computedTimeSlots.length === 0) return null;
    const earliest = [...computedTimeSlots].map((s) => s.date).sort()[0];
    return countWorkingDaysBetween(todayIso, earliest);
  }, [computedTimeSlots, todayIso]);

  const isUnderTenWorkingDays = workingDaysLead !== null && workingDaysLead < 10;

  const filteredLocations = useMemo(
    () => EVENT_LOCATIONS.filter((l) => l.spaceCategory === spaceCategory),
    [spaceCategory]
  );

  const toggleLocation = (locId: string) => {
    setSelectedLocationIds((prev) =>
      prev.includes(locId) ? prev.filter((x) => x !== locId) : [...prev, locId]
    );
  };

  const handleReviewBeforeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (honeypot) {
      setSubmittedRef('SK-00000');
      return;
    }

    if (
      !companyName.trim() ||
      !companyAddress.trim() ||
      !contactName.trim() ||
      !contactPhone.trim() ||
      !contactEmail.trim() ||
      !eventTitle.trim() ||
      !programContent.trim()
    ) {
      setErrorMsg('Vui lòng điền đầy đủ các trường thông tin bắt buộc có dấu (*).');
      return;
    }

    if (selectedLocationIds.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 01 vị trí mặt bằng dự kiến đặt sự kiện.');
      return;
    }

    if (computedTimeSlots.length === 0) {
      setErrorMsg('Vui lòng chọn ngày tổ chức sự kiện hợp lệ.');
      return;
    }

    if (computedTimeSlots.some((s) => s.date < todayIso)) {
      setErrorMsg('Ngày đăng ký không được nằm trong quá khứ. Vui lòng chọn lại.');
      return;
    }

    if (timeStart >= timeEnd || prepStart > timeStart || teardownEnd < timeEnd) {
      setErrorMsg(
        'Khung giờ chưa hợp lệ: Cần đảm bảo Giờ chuẩn bị <= Giờ bắt đầu < Giờ kết thúc <= Giờ tháo dỡ.'
      );
      return;
    }

    if (isUnderTenWorkingDays && config.tenDayRuleMode === 'strict') {
      setErrorMsg(
        `Hồ sơ tổ chức sự kiện tại sân trường cần nộp trước tối thiểu 10 ngày làm việc (hiện chỉ còn ${workingDaysLead} ngày làm việc).`
      );
      return;
    }

    if (localConflicts.length > 0) {
      setErrorMsg(
        'Vị trí và ngày bạn chọn đã có đơn vị giữ chỗ / đã duyệt. Hệ thống không tiếp nhận nộp trùng lịch.'
      );
      return;
    }

    if (needsConstructionOrPower) {
      const validStaff = staffList.filter((s) => s.fullName.trim() && s.cccd.trim());
      if (validStaff.length === 0) {
        setErrorMsg(
          'Sự kiện có thi công / dùng điện / đưa xe vào trường: Vui lòng nhập ít nhất 01 nhân sự kèm số CCCD.'
        );
        return;
      }
    }

    if (!agreedRules) {
      setErrorMsg('Vui lòng xác nhận cam kết tuân thủ quy định tổ chức sự kiện của Trường.');
      return;
    }

    if (captchaRef.current && !captchaRef.current.validate()) {
      setErrorMsg('Kết quả phép tính xác thực chưa đúng.');
      return;
    }

    setSubmitting(true);
    try {
      const liveCheck = await findLiveConflictsForSlots(selectedLocationIds, computedTimeSlots);
      if (!liveCheck.checkFailed && liveCheck.conflicts.length > 0) {
        setErrorMsg(
          `Vị trí ${liveCheck.conflicts[0].locationName} ngày ${formatDisplayDate(liveCheck.conflicts[0].date)} vừa có đơn vị khác đăng ký trước. Vui lòng chọn vị trí hoặc ngày khác.`
        );
        return;
      }
      setShowConfirmModal(true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const rl = checkClientSubmitRateLimit(6);
      if (!rl.allowed) {
        setErrorMsg(rl.reason || 'Vượt quá giới hạn gửi hồ sơ tạm thời.');
        setShowConfirmModal(false);
        return;
      }

      const cleanStaff = staffList.filter((s) => s.fullName.trim());
      const cleanEquip = equipmentList.filter((eq) => eq.name.trim());
      const totalPeople = Math.max(staffMale + staffFemale, cleanStaff.length, 1);

      const res = await createEventRegistration({
        companyName: companyName.trim(),
        companyAddress: companyAddress.trim(),
        taxCode: taxCode.trim(),
        eventTitle: eventTitle.trim(),
        organizerType,
        spaceCategory,
        setupFormat,
        locationIds: selectedLocationIds,
        timeSlots: computedTimeSlots,
        contactName: contactName.trim(),
        contactTitle: contactTitle.trim(),
        contactPhone: contactPhone.trim(),
        contactEmail: contactEmail.trim(),
        representativeCccd: supervisorCccd.trim(),
        representativePermanentAddress: representativePermanentAddress.trim(),
        supervisorName: (supervisorName || contactName).trim(),
        supervisorCccd: supervisorCccd.trim(),
        supervisorPhone: (supervisorPhone || contactPhone).trim(),
        programContent: programContent.trim(),
        areaSize: areaSize.trim(),
        staffCount: totalPeople,
        staffMale,
        staffFemale,
        needsConstructionOrPower,
        hasSamplingFood,
        hasCommunicationPlan,
        communicationDetails: communicationDetails.trim(),
        samplingDetails: samplingDetails.trim(),
        notes: notes.trim(),
        staffList: cleanStaff,
        equipmentList: cleanEquip,
        source: 'portal',
      });

      const emailRes = await sendEventRegistrationEmails(res.record, config);
      if (emailRes.staffSent || emailRes.userSent) {
        setEmailStatusMsg(
          `Đã gửi thông báo EmailJS (${[
            emailRes.staffSent ? 'cán bộ ICC' : '',
            emailRes.userSent ? 'email xác nhận đối tác' : '',
          ]
            .filter(Boolean)
            .join(' & ')}).`
        );
      } else {
        setEmailStatusMsg('Hồ sơ đã lưu trực tiếp vào hệ thống quản trị ICC (/admin/business/).');
      }

      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }

      const trimmedPhone = contactPhone.trim();
      setSubmittedPhone(trimmedPhone);
      setSubmittedRef(res.refCode);
      appNotify.toast.success(
        `Nộp hồ sơ thành công! Dùng SĐT ${trimmedPhone} hoặc mã ${res.refCode} để tra cứu tiến trình xử lý.`
      );
      setShowConfirmModal(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể gửi hồ sơ lúc này.';
      setErrorMsg(msg);
      appNotify.toast.error(msg);
      setShowConfirmModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedRef) {
    return (
      <div className="ev-page">
        <PublicHeader />
        <main className="ev-container">
          <div className="ev-shell" style={{ maxWidth: 680, margin: '20px auto' }}>
            <div className="ev-shell-header">
              <div>
                <h1 className="ev-page-title">Tiếp nhận Hồ sơ Sự kiện Thành công</h1>
                <p className="ev-page-sub">Tiếp nhận trực tuyến tại Trung tâm Thông tin - Truyền thông (ICC)</p>
              </div>
            </div>
            <div className="ev-body">
              <div className="ev-alert ev-alert-success">
                <strong>Đăng ký giữ chỗ &amp; nộp hồ sơ thành công.</strong>
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {submittedPhone && (
                    <div>
                      Số điện thoại tra cứu tiến độ:{' '}
                      <strong style={{ fontSize: 15, color: '#0f172a' }}>{submittedPhone}</strong>
                    </div>
                  )}
                  <div>
                    Mã hồ sơ lưu trữ: <strong style={{ fontSize: 15 }}>{submittedRef}</strong>
                  </div>
                </div>
              </div>

              <div className="ev-alert ev-alert-info" style={{ marginTop: 10 }}>
                <strong>Hướng dẫn tra cứu tiến trình xử lý hồ sơ:</strong>
                <div style={{ marginTop: 4 }}>
                  Vị trí mặt bằng đã được giữ chỗ tạm thời. Quý đơn vị chỉ cần nhập{' '}
                  <strong>Số điện thoại đã đăng ký{submittedPhone ? ` (${submittedPhone})` : ''}</strong> vào
                  ô tìm kiếm tại Cổng Lịch mặt bằng hoặc mục <strong>Các chức năng &rarr; Tra cứu hồ sơ</strong> để
                  theo dõi 4 bước xử lý (Tiếp nhận &rarr; Phối hợp đơn vị &rarr; Trình BGH &rarr; Đã duyệt).
                </div>
              </div>

              {emailStatusMsg && <p style={{ fontSize: 13, color: '#334155' }}>{emailStatusMsg}</p>}
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
                <Link
                  href={`/su-kien/?ref=${encodeURIComponent(submittedRef)}`}
                  className="ev-btn ev-btn-primary"
                >
                  Theo dõi tiến độ hồ sơ ngay
                </Link>
                <button
                  type="button"
                  className="ev-btn"
                  onClick={async () => {
                    const copyVal = submittedPhone || submittedRef;
                    try {
                      await navigator.clipboard.writeText(copyVal);
                      appNotify.toast.success(`Đã sao chép thông tin tra cứu: ${copyVal}`);
                    } catch {
                      appNotify.toast.info(`Thông tin tra cứu: ${copyVal}`);
                    }
                  }}
                >
                  Sao chép SĐT tra cứu
                </button>
                <Link href="/su-kien/" className="ev-btn">
                  Xem Bảng lịch mặt bằng
                </Link>
                <a
                  href={ICC_EVENT_DRIVE_FOLDER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ev-btn"
                >
                  Tải Hồ sơ mẫu (Drive)
                </a>
              </div>
            </div>
          </div>
        </main>
        <PublicFooter />
      </div>
    );
  }

  return (
    <div className="ev-page">
      <PublicHeader />

      <main className="ev-container">
        <div className="ev-shell" style={{ marginBottom: 16 }}>
          <div className="ev-shell-header">
            <div>
              <h1 className="ev-page-title">Phiếu Đăng ký Tổ chức Sự kiện &amp; Đặt Mặt bằng IUH</h1>
              <p className="ev-page-sub">Tiếp nhận trực tuyến tại Trung tâm Thông tin - Truyền thông (ICC)</p>
            </div>
            <Link href="/su-kien/" className="ev-btn">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M19 12H5" />
                <path d="m12 19-7-7 7-7" />
              </svg>
              <span>Quay lại Lịch mặt bằng</span>
            </Link>
          </div>
        </div>
        <form onSubmit={handleReviewBeforeSubmit} noValidate>
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            style={{ position: 'absolute', left: '-9999px', width: 1, height: 1 }}
            aria-hidden="true"
          />

          <div className="ev-form-layout">
            <div>
              {errorMsg && <div className="ev-alert ev-alert-danger">{errorMsg}</div>}

              {localConflicts.length > 0 && (
                <div className="ev-alert ev-alert-danger">
                  <strong>Phát hiện trùng lịch mặt bằng (hệ thống không cho nộp trùng):</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                    {localConflicts.map((c) => (
                      <li key={`${c.locationId}_${c.date}_${c.refCode}`}>
                        {c.locationName} ngày {formatDisplayDate(c.date)} ({c.timeStart}–{c.timeEnd}) đã có:{' '}
                        <strong>{c.companyName}</strong> [{STATUS_LABELS[c.status]}]
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {isUnderTenWorkingDays && (
                <div className={`ev-alert ${config.tenDayRuleMode === 'strict' ? 'ev-alert-danger' : 'ev-alert-warn'}`}>
                  <strong>Lưu ý thời hạn nộp hồ sơ:</strong> Hồ sơ sự kiện sân trường cần gửi trước tối thiểu <strong>10 ngày làm việc</strong> (hiện còn <strong>{workingDaysLead}</strong> ngày làm việc).
                  {config.tenDayRuleMode === 'advisory' &&
                    ' Phiếu sẽ được gắn cờ xử lý gấp để ICC xem xét ưu tiên hoặc xin chủ trương đặc biệt.'}
                </div>
              )}

              {/* PHẦN 1 */}
              <RevealSection delayMs={20}>
              <section className="ev-section-card">
                <h2 className="ev-section-title">1. Thông tin Doanh nghiệp / Đơn vị đề nghị</h2>
                <div className="ev-grid-2">
                  <div className="ev-field">
                    <label className="ev-label">
                      Tên Công ty / Đơn vị thực hiện <span className="ev-req">*</span>
                    </label>
                    <input
                      type="text"
                      className="ev-input"
                      required
                      placeholder="VD: Công ty TNHH ABC / Ngân hàng..."
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                    />
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">Phân loại đơn vị</label>
                    <select
                      className="ev-select"
                      value={organizerType}
                      onChange={(e) => setOrganizerType(e.target.value as EventOrganizerType)}
                    >
                      <option value="business">Doanh nghiệp / Đối tác bên ngoài</option>
                      <option value="internal_unit">Khoa / Viện / Phòng / Đoàn thể IUH</option>
                      <option value="school_event">Chương trình phối hợp cấp Trường</option>
                    </select>
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">
                      Địa chỉ trụ sở đơn vị <span className="ev-req">*</span>
                    </label>
                    <input
                      type="text"
                      className="ev-input"
                      required
                      placeholder="Số nhà, đường, quận/huyện, tỉnh/thành"
                      value={companyAddress}
                      onChange={(e) => setCompanyAddress(e.target.value)}
                    />
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">Mã số thuế (nếu là doanh nghiệp)</label>
                    <input
                      type="text"
                      className="ev-input"
                      placeholder="VD: 031xxxxxxx"
                      value={taxCode}
                      onChange={(e) => setTaxCode(e.target.value)}
                    />
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">
                      Họ tên người liên hệ / Đại diện <span className="ev-req">*</span>
                    </label>
                    <input
                      type="text"
                      className="ev-input"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                    />
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">Chức vụ</label>
                    <input
                      type="text"
                      className="ev-input"
                      placeholder="VD: Chuyên viên Sự kiện / Quản lý dự án"
                      value={contactTitle}
                      onChange={(e) => setContactTitle(e.target.value)}
                    />
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">
                      Số điện thoại / Zalo liên hệ <span className="ev-req">*</span>
                    </label>
                    <input
                      type="tel"
                      className="ev-input"
                      required
                      placeholder="VD: 0901234567"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                    />
                    <span style={{ fontSize: 11.5, color: '#64748b' }}>
                      Dùng SĐT này để tra cứu trực tiếp tiến trình xử lý hồ sơ.
                    </span>
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">
                      Email nhận kết quả duyệt <span className="ev-req">*</span>
                    </label>
                    <input
                      type="email"
                      className="ev-input"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div className="ev-grid-3" style={{ marginTop: 12 }}>
                  <div className="ev-field">
                    <label className="ev-label">Nhân sự giám sát tại trường</label>
                    <input
                      type="text"
                      className="ev-input"
                      placeholder="Mặc định lấy theo người liên hệ"
                      value={supervisorName}
                      onChange={(e) => setSupervisorName(e.target.value)}
                    />
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">Số CCCD người giám sát</label>
                    <input
                      type="text"
                      className="ev-input"
                      placeholder="Dùng xuất Biên bản vào trường"
                      value={supervisorCccd}
                      onChange={(e) => setSupervisorCccd(e.target.value)}
                    />
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">SĐT trực tại hiện trường</label>
                    <input
                      type="tel"
                      className="ev-input"
                      value={supervisorPhone}
                      onChange={(e) => setSupervisorPhone(e.target.value)}
                    />
                  </div>
                </div>
              </section>
              </RevealSection>

              {/* PHẦN 2 */}
              <RevealSection delayMs={60}>
              <section className="ev-section-card">
                <h2 className="ev-section-title">2. Chọn Vị trí Mặt bằng &amp; Thời gian Tổ chức</h2>

                <div className="ev-grid-2" style={{ marginBottom: 12 }}>
                  <div className="ev-field">
                    <label className="ev-label">Nhóm vị trí</label>
                    <div className="ev-seg">
                      <button
                        type="button"
                        className={`ev-seg-btn ${spaceCategory === 'ban_booth' ? 'active' : ''}`}
                        onClick={() => {
                          setSpaceCategory('ban_booth');
                          setSelectedLocationIds([]);
                          setSetupFormat('ban_12x20');
                        }}
                      >
                        Đặt bàn / Booth (12 vị trí)
                      </button>
                      <button
                        type="button"
                        className={`ev-seg-btn ${spaceCategory === 'backdrop' ? 'active' : ''}`}
                        onClick={() => {
                          setSpaceCategory('backdrop');
                          setSelectedLocationIds([]);
                          setSetupFormat('backdrop');
                        }}
                      >
                        Đặt Backdrop (10 vị trí)
                      </button>
                    </div>
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">Hình thức lắp đặt</label>
                    <select
                      className="ev-select"
                      value={setupFormat}
                      onChange={(e) => setSetupFormat(e.target.value as EventSetupFormat)}
                    >
                      {Object.entries(SETUP_FORMAT_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="ev-label" style={{ display: 'block', marginBottom: 6 }}>
                  Chọn vị trí đề xuất <span className="ev-req">*</span>
                </label>
                <div className="ev-loc-grid" style={{ marginBottom: 14 }}>
                  {filteredLocations.map((loc) => {
                    const checked = selectedLocationIds.includes(loc.id);
                    return (
                      <label
                        key={loc.id}
                        className={`ev-loc-item ${checked ? 'selected' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleLocation(loc.id)}
                          style={{ marginTop: 2 }}
                        />
                        <div>
                          <div className="ev-loc-item-name">{loc.name}</div>
                          <div className="ev-loc-item-rule">{loc.capacityRule}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>

                <div className="ev-field" style={{ marginBottom: 10 }}>
                  <label className="ev-label">Chế độ lịch</label>
                  <div className="ev-seg" style={{ width: 'fit-content' }}>
                    <button
                      type="button"
                      className={`ev-seg-btn ${timeMode === 'single' ? 'active' : ''}`}
                      onClick={() => setTimeMode('single')}
                    >
                      1 Ngày
                    </button>
                    <button
                      type="button"
                      className={`ev-seg-btn ${timeMode === 'range' ? 'active' : ''}`}
                      onClick={() => setTimeMode('range')}
                    >
                      Chuỗi nhiều ngày
                    </button>
                    <button
                      type="button"
                      className={`ev-seg-btn ${timeMode === 'custom' ? 'active' : ''}`}
                      onClick={() => setTimeMode('custom')}
                    >
                      Nhiều ngày tùy chọn
                    </button>
                  </div>
                </div>

                {timeMode === 'single' && (
                  <div className="ev-grid-2" style={{ marginBottom: 12 }}>
                    <div className="ev-field">
                      <label className="ev-label">
                        Ngày tổ chức <span className="ev-req">*</span>
                      </label>
                      <input
                        type="date"
                        min={todayIso}
                        className="ev-input"
                        value={singleDate}
                        onChange={(e) => setSingleDate(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {timeMode === 'range' && (
                  <div className="ev-grid-3" style={{ marginBottom: 12 }}>
                    <div className="ev-field">
                      <label className="ev-label">Từ ngày</label>
                      <input
                        type="date"
                        min={todayIso}
                        className="ev-input"
                        value={rangeStartDate}
                        onChange={(e) => setRangeStartDate(e.target.value)}
                      />
                    </div>
                    <div className="ev-field">
                      <label className="ev-label">Đến ngày</label>
                      <input
                        type="date"
                        min={rangeStartDate || todayIso}
                        className="ev-input"
                        value={rangeEndDate}
                        onChange={(e) => setRangeEndDate(e.target.value)}
                      />
                    </div>
                    <div className="ev-field">
                      <label className="ev-label">Lọc ngày trong tuần</label>
                      <select
                        className="ev-select"
                        value={rangeFilter}
                        onChange={(e) => setRangeFilter(e.target.value as 'all' | 'weekdays' | 'weekends')}
                      >
                        <option value="weekdays">Thứ Hai – Thứ Sáu</option>
                        <option value="all">Tất cả các ngày</option>
                        <option value="weekends">Chỉ Thứ Bảy &amp; Chủ Nhật</option>
                      </select>
                    </div>
                  </div>
                )}

                {timeMode === 'custom' && (
                  <div className="ev-field" style={{ marginBottom: 12 }}>
                    <label className="ev-label">Nhập các ngày (mỗi dòng hoặc cách bằng dấu phẩy, DD/MM/YYYY hoặc YYYY-MM-DD)</label>
                    <textarea
                      rows={3}
                      className="ev-textarea"
                      placeholder="VD: 20/12/2026, 22/12/2026"
                      value={customDatesInput}
                      onChange={(e) => setCustomDatesInput(e.target.value)}
                    />
                  </div>
                )}

                <div className="ev-grid-2" style={{ gap: 10 }}>
                  <div className="ev-grid-2">
                    <div className="ev-field">
                      <label className="ev-label">Giờ chuẩn bị / lắp đặt</label>
                      <input
                        type="time"
                        className="ev-input"
                        value={prepStart}
                        onChange={(e) => setPrepStart(e.target.value)}
                      />
                    </div>
                    <div className="ev-field">
                      <label className="ev-label">Giờ bắt đầu sự kiện</label>
                      <input
                        type="time"
                        className="ev-input"
                        value={timeStart}
                        onChange={(e) => setTimeStart(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="ev-grid-2">
                    <div className="ev-field">
                      <label className="ev-label">Giờ kết thúc sự kiện</label>
                      <input
                        type="time"
                        className="ev-input"
                        value={timeEnd}
                        onChange={(e) => setTimeEnd(e.target.value)}
                      />
                    </div>
                    <div className="ev-field">
                      <label className="ev-label">Giờ hoàn tất tháo dỡ</label>
                      <input
                        type="time"
                        className="ev-input"
                        value={teardownEnd}
                        onChange={(e) => setTeardownEnd(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </section>
              </RevealSection>

              {/* PHẦN 3 */}
              <RevealSection delayMs={90}>
              <section className="ev-section-card">
                <h2 className="ev-section-title">3. Nội dung Chương trình, An toàn &amp; Nhân sự Vào trường</h2>
                <div className="ev-field" style={{ marginBottom: 12 }}>
                  <label className="ev-label">
                    Tên sự kiện / Chương trình <span className="ev-req">*</span>
                  </label>
                  <input
                    type="text"
                    className="ev-input"
                    required
                    placeholder="VD: Gian hàng trải nghiệm sản phẩm & Tư vấn nghề nghiệp sinh viên IUH"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                  />
                </div>
                <div className="ev-field" style={{ marginBottom: 12 }}>
                  <label className="ev-label">
                    Nội dung chi tiết &amp; hình thức hoạt động <span className="ev-req">*</span>
                  </label>
                  <textarea
                    rows={3}
                    className="ev-textarea"
                    required
                    placeholder="Mô tả chi tiết hoạt động, minigame, phát sampling (nếu có ghi rõ số lượng, dung tích)..."
                    value={programContent}
                    onChange={(e) => setProgramContent(e.target.value)}
                  />
                </div>

                <div className="ev-grid-3" style={{ marginBottom: 12 }}>
                  <div className="ev-field">
                    <label className="ev-label">Kích thước / Quy mô mặt bằng</label>
                    <input
                      type="text"
                      className="ev-input"
                      value={areaSize}
                      onChange={(e) => setAreaSize(e.target.value)}
                    />
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">Số nhân sự Nam</label>
                    <input
                      type="number"
                      min={0}
                      className="ev-input"
                      value={staffMale}
                      onChange={(e) => setStaffMale(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">Số nhân sự Nữ</label>
                    <input
                      type="number"
                      min={0}
                      className="ev-input"
                      value={staffFemale}
                      onChange={(e) => setStaffFemale(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12, fontSize: 13 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={needsConstructionOrPower}
                      onChange={(e) => setNeedsConstructionOrPower(e.target.checked)}
                    />
                    <span>
                      Có lắp dựng kết cấu / thi công / đấu nối nguồn điện / đưa xe vận chuyển vào trường
                      <em> (tự động áp dụng quy trình ký 3 bên &amp; cam kết ATVSLĐ)</em>
                    </span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={hasSamplingFood}
                      onChange={(e) => setHasSamplingFood(e.target.checked)}
                    />
                    <span>Có phát mẫu dùng thử là đồ ăn / thức uống (yêu cầu hồ sơ ATVSTP &amp; lưu mẫu)</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={hasCommunicationPlan}
                      onChange={(e) => setHasCommunicationPlan(e.target.checked)}
                    />
                    <span>Có treo băng rôn / standee hoặc đề nghị đăng bài truyền thông trước sự kiện</span>
                  </label>
                </div>

                {hasSamplingFood && (
                  <div className="ev-field" style={{ marginBottom: 12 }}>
                    <label className="ev-label">Chi tiết sản phẩm phát mẫu &amp; giấy chứng nhận ATVSTP</label>
                    <input
                      type="text"
                      className="ev-input"
                      placeholder="VD: 2.000 lon nước giải khát 330ml, đã có công bố ATTP..."
                      value={samplingDetails}
                      onChange={(e) => setSamplingDetails(e.target.value)}
                    />
                  </div>
                )}

                {hasCommunicationPlan && (
                  <div className="ev-field" style={{ marginBottom: 12 }}>
                    <label className="ev-label">Chi tiết hạng mục truyền thông (Standee / Băng rôn / Bài viết)</label>
                    <input
                      type="text"
                      className="ev-input"
                      value={communicationDetails}
                      onChange={(e) => setCommunicationDetails(e.target.value)}
                    />
                  </div>
                )}

                {/* Bảng Nhân sự */}
                <div style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span className="ev-label">
                      Danh sách nhân sự vào trường {needsConstructionOrPower && <span className="ev-req">*</span>}
                    </span>
                    <button
                      type="button"
                      className="ev-link-btn"
                      onClick={() =>
                        setStaffList((prev) => [
                          ...prev,
                          { fullName: '', cccd: '', role: 'Nhân sự sự kiện', dutyNote: '' },
                        ])
                      }
                    >
                      + Thêm nhân sự
                    </button>
                  </div>
                  <div className="ev-mini-table-wrap">
                    <table className="ev-mini-table">
                      <thead>
                        <tr>
                          <th>Họ và tên</th>
                          <th>Số CCCD</th>
                          <th>Vai trò</th>
                          <th>Ghi chú ngày trực</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {staffList.map((row, idx) => (
                          <tr key={idx}>
                            <td>
                              <input
                                type="text"
                                className="ev-input"
                                value={row.fullName}
                                onChange={(e) => {
                                  const next = [...staffList];
                                  next[idx] = { ...next[idx], fullName: e.target.value };
                                  setStaffList(next);
                                }}
                              />
                            </td>
                            <td>
                              <input
                                type="text"
                                className="ev-input"
                                value={row.cccd}
                                onChange={(e) => {
                                  const next = [...staffList];
                                  next[idx] = { ...next[idx], cccd: e.target.value };
                                  setStaffList(next);
                                }}
                              />
                            </td>
                            <td>
                              <input
                                type="text"
                                className="ev-input"
                                value={row.role}
                                onChange={(e) => {
                                  const next = [...staffList];
                                  next[idx] = { ...next[idx], role: e.target.value };
                                  setStaffList(next);
                                }}
                              />
                            </td>
                            <td>
                              <input
                                type="text"
                                className="ev-input"
                                value={row.dutyNote || ''}
                                onChange={(e) => {
                                  const next = [...staffList];
                                  next[idx] = { ...next[idx], dutyNote: e.target.value };
                                  setStaffList(next);
                                }}
                              />
                            </td>
                            <td>
                              {staffList.length > 1 && (
                                <button
                                  type="button"
                                  className="ev-link-btn"
                                  style={{ color: '#dc2626' }}
                                  onClick={() => setStaffList(staffList.filter((_, i) => i !== idx))}
                                >
                                  Xóa
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Bảng Thiết bị */}
                <div style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span className="ev-label">Danh sách thiết bị / vật tư / xe mang vào trường</span>
                    <button
                      type="button"
                      className="ev-link-btn"
                      onClick={() =>
                        setEquipmentList((prev) => [...prev, { name: '', unit: 'Cái', quantity: 1 }])
                      }
                    >
                      + Thêm thiết bị
                    </button>
                  </div>
                  {equipmentList.length > 0 && (
                    <div className="ev-mini-table-wrap">
                      <table className="ev-mini-table">
                        <thead>
                          <tr>
                            <th>Tên thiết bị / Xe</th>
                            <th>Đơn vị tính</th>
                            <th>Số lượng</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {equipmentList.map((eq, idx) => (
                            <tr key={idx}>
                              <td>
                                <input
                                  type="text"
                                  className="ev-input"
                                  value={eq.name}
                                  onChange={(e) => {
                                    const next = [...equipmentList];
                                    next[idx] = { ...next[idx], name: e.target.value };
                                    setEquipmentList(next);
                                  }}
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  className="ev-input"
                                  value={eq.unit}
                                  onChange={(e) => {
                                    const next = [...equipmentList];
                                    next[idx] = { ...next[idx], unit: e.target.value };
                                    setEquipmentList(next);
                                  }}
                                />
                              </td>
                              <td>
                                <input
                                  type="number"
                                  min={1}
                                  className="ev-input"
                                  value={eq.quantity}
                                  onChange={(e) => {
                                    const next = [...equipmentList];
                                    next[idx] = {
                                      ...next[idx],
                                      quantity: Math.max(1, Number(e.target.value) || 1),
                                    };
                                    setEquipmentList(next);
                                  }}
                                />
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="ev-link-btn"
                                  style={{ color: '#dc2626' }}
                                  onClick={() =>
                                    setEquipmentList(equipmentList.filter((_, i) => i !== idx))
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

                <div className="ev-field">
                  <label className="ev-label">Địa chỉ thường trú đại diện / Ghi chú thêm</label>
                  <input
                    type="text"
                    className="ev-input"
                    placeholder="Ghi chú thêm cho Trung tâm TT-TT hoặc địa chỉ thường trú người cam kết..."
                    value={representativePermanentAddress}
                    onChange={(e) => setRepresentativePermanentAddress(e.target.value)}
                  />
                </div>
                <div className="ev-field" style={{ marginTop: 10 }}>
                  <label className="ev-label">Yêu cầu phối hợp bổ sung (nếu có)</label>
                  <input
                    type="text"
                    className="ev-input"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </section>
              </RevealSection>

              {/* PHẦN 4: CAM KẾT & CAPTCHA */}
              <RevealSection delayMs={120}>
              <section className="ev-section-card">
                <div style={{ marginBottom: 12 }}>
                  <MathCaptcha ref={captchaRef} />
                </div>

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, cursor: 'pointer', marginBottom: 14 }}>
                  <input
                    type="checkbox"
                    checked={agreedRules}
                    onChange={(e) => setAgreedRules(e.target.checked)}
                    style={{ marginTop: 3 }}
                  />
                  <span>
                    Tôi đã đối chiếu lịch trống trên hệ thống, cam kết tuân thủ quy định tổ chức sự kiện tại Trường, hoàn trả nguyên trạng mặt bằng và đảm bảo an toàn trong suốt thời gian thực hiện.
                  </span>
                </label>

                <button
                  type="submit"
                  className="ev-btn ev-btn-primary"
                  disabled={submitting || localConflicts.length > 0}
                  style={{ width: '100%', padding: '11px 16px' }}
                >
                  {submitting ? 'Đang kiểm tra & xử lý...' : 'Xem lại thông tin & Gửi hồ sơ'}
                </button>
              </section>
              </RevealSection>
            </div>

            {/* CỘT PHẢI: TÓM TẮT & QUY ĐỊNH */}
            <aside className="ev-side-sticky">
              <div className="ev-section-card" style={{ marginBottom: 0 }}>
                <h3 className="ev-section-title">Tóm tắt giữ chỗ hiện tại</h3>
                <div style={{ fontSize: 12.5, color: '#334155', lineHeight: 1.55 }}>
                  <div>
                    <strong>Vị trí đã chọn ({selectedLocationIds.length}):</strong>{' '}
                    {selectedLocationIds.length > 0
                      ? selectedLocationIds.map(getLocationName).join(', ')
                      : 'Chưa chọn'}
                  </div>
                  <div style={{ marginTop: 6 }}>
                    <strong>Số ngày tổ chức:</strong> {computedTimeSlots.length} ngày
                  </div>
                  {computedTimeSlots.length > 0 && (
                    <div style={{ marginTop: 4 }}>
                      {computedTimeSlots.slice(0, 4).map((s) => (
                        <div key={s.date}>
                          - {formatWeekdayVi(s.date)} {formatDisplayDate(s.date)} ({s.prepStart}–{s.teardownEnd})
                        </div>
                      ))}
                      {computedTimeSlots.length > 4 && (
                        <div>... và {computedTimeSlots.length - 4} ngày khác</div>
                      )}
                    </div>
                  )}
                  <div style={{ marginTop: 8 }}>
                    <strong>Kiểm tra trùng lịch:</strong>{' '}
                    {localConflicts.length > 0 ? (
                      <span style={{ color: '#dc2626', fontWeight: 700 }}>
                        Trùng {localConflicts.length} vị trí/ngày (Khóa gửi)
                      </span>
                    ) : selectedLocationIds.length > 0 && computedTimeSlots.length > 0 ? (
                      <span style={{ color: '#166534', fontWeight: 700 }}>Còn trống, có thể đăng ký</span>
                    ) : (
                      <span>Chưa đủ dữ liệu kiểm tra</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="ev-section-card" style={{ marginBottom: 0 }}>
                <h3 className="ev-section-title">Lưu ý &amp; Quy định bắt buộc</h3>
                <ul className="ev-rule-list">
                  {config.rulesSummary.map((rule, i) => (
                    <li key={i}>{rule}</li>
                  ))}
                </ul>
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #f1f5f9', fontSize: 12, color: '#475569' }}>
                  <strong>Biểu mẫu &amp; Quy định sự kiện:</strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                    <a
                      href={ICC_EVENT_DRIVE_FOLDER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ev-btn"
                      style={{ width: '100%' }}
                    >
                      Mở thư mục Hồ sơ Drive ICC
                    </a>
                    <a
                      href={ICC_REGULATION_PDF_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ev-btn"
                      style={{ width: '100%' }}
                    >
                      Xem văn bản quy định (PDF)
                    </a>
                  </div>
                  <div style={{ marginTop: 10 }}>
                    <strong>Đầu mối hỗ trợ ICC:</strong>
                    <div>ĐT: {config.hotlinePhone}</div>
                    <div>Email: {config.hotlineEmail}</div>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </form>
      </main>

      {showConfirmModal && (
        <div className="ev-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setShowConfirmModal(false)}>
          <div className="ev-modal">
            <div className="ev-modal-head">
              <h3 className="ev-modal-title">Xác nhận thông tin đăng ký trước khi gửi</h3>
              <button type="button" className="ev-btn" onClick={() => setShowConfirmModal(false)}>
                Sửa lại
              </button>
            </div>
            <div className="ev-modal-body">
              <p><strong>Đơn vị đề nghị:</strong> {companyName}</p>
              <p><strong>Tên sự kiện:</strong> {eventTitle}</p>
              <p><strong>Liên hệ:</strong> {contactName} — {contactPhone} ({contactEmail})</p>
              <p><strong>Vị trí:</strong> {selectedLocationIds.map(getLocationName).join(', ')}</p>
              <p>
                <strong>Thời gian ({computedTimeSlots.length} ngày):</strong>{' '}
                {computedTimeSlots
                  .map((s) => `${formatDisplayDate(s.date)} (${s.prepStart}–${s.teardownEnd})`)
                  .join('; ')}
              </p>
              {needsConstructionOrPower && (
                <div className="ev-alert ev-alert-warn" style={{ marginBottom: 0 }}>
                  Hồ sơ có thi công/điện: Hệ thống sẽ gắn luồng phối hợp 3 bên (TT TT-TT, Phòng Dịch vụ, Phòng QL KTX).
                </div>
              )}
            </div>
            <div className="ev-modal-foot">
              <button
                type="button"
                className="ev-btn"
                disabled={submitting}
                onClick={() => setShowConfirmModal(false)}
              >
                Quay lại
              </button>
              <button
                type="button"
                className="ev-btn ev-btn-primary"
                disabled={submitting}
                onClick={handleConfirmSubmit}
              >
                {submitting ? 'Đang gửi...' : 'Xác nhận gửi hồ sơ'}
              </button>
            </div>
          </div>
        </div>
      )}

      <PublicFooter />
    </div>
  );
}

export default function EventRegistrationPage() {
  return (
    <Suspense
      fallback={
        <div className="ev-page">
          <div className="ev-container">
            <div className="ev-alert ev-alert-info">Đang tải biểu mẫu đăng ký sự kiện...</div>
          </div>
        </div>
      }
    >
      <RegistrationFormContent />
    </Suspense>
  );
}
