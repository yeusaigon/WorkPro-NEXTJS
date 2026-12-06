'use client';

import '../su-kien.css';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import MathCaptcha, { type MathCaptchaRef } from '@/app/components/MathCaptcha';
import RevealSection from '@/app/components/RevealSection';
import PublicHeader from '@/app/components/PublicHeader';
import PublicFooter from '@/app/components/PublicFooter';
import IuhUnitSelect from '@/app/components/IuhUnitSelect';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import {
  DEFAULT_SITE_PORTAL_CONFIG,
  subscribeSitePortalConfig,
  type SitePortalConfig,
} from '@/lib/site-config-service';
import {
  DEFAULT_EVENT_NOTIFICATION_CONFIG,
  EVENT_LOCATIONS,
  ICC_EVENT_DRIVE_FOLDER_URL,
  SETUP_FORMAT_LABELS,
  STATUS_LABELS,
  countWorkingDaysBetween,
  expandDatesBetween,
  formatDisplayDate,
  formatWeekdayVi,
  getLocationName,
  getRequiredScanDocuments,
  getTodayIso,
  isPubliclyVisibleSlot,
  sanitizePublicHttpUrl,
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
  const [portalConfig, setPortalConfig] = useState<SitePortalConfig>(DEFAULT_SITE_PORTAL_CONFIG);
  const [existingSlots, setExistingSlots] = useState<EventPublicSlotRecord[]>([]);

  // 1. Đơn vị & người phụ trách
  const [organizerType, setOrganizerType] = useState<EventOrganizerType>('business');
  const [companyName, setCompanyName] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [sameSupervisorAsContact, setSameSupervisorAsContact] = useState(true);
  const [supervisorName, setSupervisorName] = useState('');
  const [supervisorCccd, setSupervisorCccd] = useState('');
  const [supervisorPhone, setSupervisorPhone] = useState('');

  // 2. Mặt bằng & thời gian (chỉ còn 1 chế độ chuỗi ngày bao hàm cả chọn 1 ngày + Bắt đầu / Kết thúc)
  const [spaceCategory, setSpaceCategory] = useState<EventSpaceCategory>(() => {
    const matched = EVENT_LOCATIONS.find((l) => l.id === prefillLoc);
    return matched ? matched.spaceCategory : 'ban_booth';
  });
  const [setupFormat, setSetupFormat] = useState<EventSetupFormat>(() => {
    const matched = EVENT_LOCATIONS.find((l) => l.id === prefillLoc);
    if (matched?.spaceCategory === 'backdrop') return 'backdrop';
    if (prefillLoc === 'nha_e_thang_cuon') return 'booth_3x3';
    return 'ban_12x20';
  });
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>(() =>
    prefillLoc ? [prefillLoc] : []
  );

  const initialDate = prefillDate >= todayIso ? prefillDate : '';
  const [rangeStartDate, setRangeStartDate] = useState(initialDate);
  const [rangeEndDate, setRangeEndDate] = useState(initialDate);
  const [rangeFilter, setRangeFilter] = useState<'all' | 'weekdays' | 'weekends'>('all');

  const [timeStart, setTimeStart] = useState('07:30');
  const [timeEnd, setTimeEnd] = useState('17:00');

  // 3. Nội dung, dùng thử, an toàn & hồ sơ bản scan
  const [eventTitle, setEventTitle] = useState('');
  const [programContent, setProgramContent] = useState('');
  const [needsConstructionOrPower, setNeedsConstructionOrPower] = useState(false);
  const [samplingCosmetics, setSamplingCosmetics] = useState(false);
  const [samplingFood, setSamplingFood] = useState(false);
  const [samplingDetails, setSamplingDetails] = useState('');
  const [hasCommunicationPlan, setHasCommunicationPlan] = useState(false);
  const [communicationDetails, setCommunicationDetails] = useState('');
  const [scanDeliveryMethod, setScanDeliveryMethod] = useState<'drive' | 'email'>('drive');
  const [scanDriveUrl, setScanDriveUrl] = useState('');
  const [notes, setNotes] = useState('');

  const [staffList, setStaffList] = useState<EventPersonnelItem[]>([
    { fullName: '', cccd: '', role: 'Nhân sự phụ trách', dutyNote: '' },
  ]);
  const [equipmentList, setEquipmentList] = useState<EventEquipmentItem[]>([]);
  const [showOptionalLogistics, setShowOptionalLogistics] = useState(false);

  // Anti-spam & xác nhận
  const [agreedRules, setAgreedRules] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const captchaRef = useRef<MathCaptchaRef>(null);

  // UI states
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [restoredDraftNotice, setRestoredDraftNotice] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [submittedPhone, setSubmittedPhone] = useState('');
  const [emailStatusMsg, setEmailStatusMsg] = useState<string | null>(null);
  const appNotify = useAppNotify();

  useEffect(() => {
    getEventNotificationConfig().then(setConfig).catch(() => undefined);
    const unsubPortal = subscribeSitePortalConfig(setPortalConfig);

    const unsub = subscribePublicEventSlotsWithFallback((items) => {
      setExistingSlots(items);
    });

    // Khôi phục nháp (bất đồng bộ nhẹ tránh cascading render)
    const draftTimer = setTimeout(() => {
      try {
        const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
        if (raw) {
          const d = JSON.parse(raw);
          const hasMeaningfulContent = Boolean(
            d.companyName ||
              d.companyAddress ||
              d.contactName ||
              d.contactPhone ||
              d.contactEmail ||
              d.eventTitle ||
              d.programContent ||
              d.needsConstructionOrPower ||
              d.samplingCosmetics ||
              d.samplingFood ||
              (Array.isArray(d.selectedLocationIds) && d.selectedLocationIds.length > 0)
          );
          if (d.organizerType) setOrganizerType(d.organizerType);
          if (d.companyName) setCompanyName(d.companyName);
          if (d.companyAddress) setCompanyAddress(d.companyAddress);
          if (d.contactName) setContactName(d.contactName);
          if (d.contactPhone) setContactPhone(d.contactPhone);
          if (d.contactEmail) setContactEmail(d.contactEmail);
          if (typeof d.sameSupervisorAsContact === 'boolean') {
            setSameSupervisorAsContact(d.sameSupervisorAsContact);
          }
          if (d.supervisorName) setSupervisorName(d.supervisorName);
          if (d.supervisorCccd) setSupervisorCccd(d.supervisorCccd);
          if (d.supervisorPhone) setSupervisorPhone(d.supervisorPhone);
          if (d.eventTitle) setEventTitle(d.eventTitle);
          if (d.programContent) setProgramContent(d.programContent);
          if (typeof d.samplingCosmetics === 'boolean') setSamplingCosmetics(d.samplingCosmetics);
          if (typeof d.samplingFood === 'boolean') setSamplingFood(d.samplingFood);
          if (d.scanDeliveryMethod === 'email' || d.scanDeliveryMethod === 'drive') {
            setScanDeliveryMethod(d.scanDeliveryMethod);
          }
          if (typeof d.scanDriveUrl === 'string') setScanDriveUrl(d.scanDriveUrl);
          if (d.notes) setNotes(d.notes);
          if (typeof d.needsConstructionOrPower === 'boolean') {
            setNeedsConstructionOrPower(d.needsConstructionOrPower);
          }
          if (typeof d.hasCommunicationPlan === 'boolean') {
            setHasCommunicationPlan(d.hasCommunicationPlan);
          }
          if (typeof d.communicationDetails === 'string') {
            setCommunicationDetails(d.communicationDetails);
          }
          if (typeof d.samplingDetails === 'string') {
            setSamplingDetails(d.samplingDetails);
          }
          if (d.rangeFilter === 'all' || d.rangeFilter === 'weekdays' || d.rangeFilter === 'weekends') {
            setRangeFilter(d.rangeFilter);
          }
          if (Array.isArray(d.staffList) && d.staffList.length > 0) {
            setStaffList(d.staffList);
          }
          if (Array.isArray(d.equipmentList) && d.equipmentList.length > 0) {
            setEquipmentList(d.equipmentList);
          }
          if (!prefillLoc && Array.isArray(d.selectedLocationIds) && d.selectedLocationIds.length > 0) {
            if (d.spaceCategory === 'backdrop' || d.spaceCategory === 'ban_booth') {
              setSpaceCategory(d.spaceCategory);
            }
            if (d.setupFormat) setSetupFormat(d.setupFormat);
            setSelectedLocationIds(d.selectedLocationIds);
          }
          if (!prefillDate && typeof d.rangeStartDate === 'string' && d.rangeStartDate >= todayIso) {
            setRangeStartDate(d.rangeStartDate);
            setRangeEndDate(
              typeof d.rangeEndDate === 'string' && d.rangeEndDate >= d.rangeStartDate
                ? d.rangeEndDate
                : d.rangeStartDate
            );
          }
          if (d.timeStart) setTimeStart(d.timeStart);
          if (d.timeEnd) setTimeEnd(d.timeEnd);
          if (hasMeaningfulContent) setRestoredDraftNotice(true);
        }
      } catch {
        // ignore
      }
    }, 0);

    return () => {
      clearTimeout(draftTimer);
      unsubPortal();
      unsub();
    };
  }, [prefillDate, prefillLoc, todayIso]);

  useEffect(() => {
    if (submittedRef) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({
            organizerType,
            companyName,
            companyAddress,
            contactName,
            contactPhone,
            contactEmail,
            sameSupervisorAsContact,
            supervisorName,
            supervisorCccd,
            supervisorPhone,
            spaceCategory,
            setupFormat,
            selectedLocationIds,
            rangeStartDate,
            rangeEndDate,
            rangeFilter,
            timeStart,
            timeEnd,
            eventTitle,
            programContent,
            needsConstructionOrPower,
            samplingCosmetics,
            samplingFood,
            samplingDetails,
            hasCommunicationPlan,
            communicationDetails,
            scanDeliveryMethod,
            scanDriveUrl,
            notes,
            staffList,
            equipmentList,
          })
        );
      } catch {
        // ignore
      }
    }, 500);
    return () => clearTimeout(t);
  }, [
    organizerType,
    companyName,
    companyAddress,
    contactName,
    contactPhone,
    contactEmail,
    sameSupervisorAsContact,
    supervisorName,
    supervisorCccd,
    supervisorPhone,
    spaceCategory,
    setupFormat,
    selectedLocationIds,
    rangeStartDate,
    rangeEndDate,
    rangeFilter,
    timeStart,
    timeEnd,
    eventTitle,
    programContent,
    needsConstructionOrPower,
    samplingCosmetics,
    samplingFood,
    samplingDetails,
    hasCommunicationPlan,
    communicationDetails,
    scanDeliveryMethod,
    scanDriveUrl,
    notes,
    staffList,
    equipmentList,
    submittedRef,
  ]);

  const handleResetDraft = () => {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setOrganizerType('business');
    setCompanyName('');
    setCompanyAddress('');
    setContactName('');
    setContactPhone('');
    setContactEmail('');
    setSameSupervisorAsContact(true);
    setSupervisorName('');
    setSupervisorCccd('');
    setSupervisorPhone('');
    setSpaceCategory('ban_booth');
    setSetupFormat('ban_12x20');
    setSelectedLocationIds([]);
    setRangeStartDate('');
    setRangeEndDate('');
    setRangeFilter('all');
    setTimeStart('07:30');
    setTimeEnd('17:00');
    setEventTitle('');
    setProgramContent('');
    setNeedsConstructionOrPower(false);
    setSamplingCosmetics(false);
    setSamplingFood(false);
    setSamplingDetails('');
    setHasCommunicationPlan(false);
    setCommunicationDetails('');
    setScanDeliveryMethod('drive');
    setScanDriveUrl('');
    setNotes('');
    setStaffList([{ fullName: '', cccd: '', role: 'Nhân sự phụ trách', dutyNote: '' }]);
    setEquipmentList([]);
    setShowOptionalLogistics(false);
    setAgreedRules(false);
    setErrorMsg(null);
    setRestoredDraftNotice(false);
    appNotify.toast.info('Đã xóa bản nháp và làm mới biểu mẫu.');
  };

  const requiredScanDocs = useMemo(
    () =>
      getRequiredScanDocuments({
        setupFormat,
        spaceCategory,
        samplingCosmetics,
        samplingFood,
      }),
    [setupFormat, spaceCategory, samplingCosmetics, samplingFood]
  );

  const isBoothOrBackdrop = spaceCategory === 'backdrop' || setupFormat !== 'ban_12x20';

  const isOverMaxRangeDays = useMemo(() => {
    if (!rangeStartDate || !rangeEndDate || rangeEndDate <= rangeStartDate) return false;
    const allDates = expandDatesBetween(rangeStartDate, rangeEndDate, rangeFilter, 60);
    return allDates.length > 45;
  }, [rangeStartDate, rangeEndDate, rangeFilter]);

  const computedTimeSlots = useMemo<EventTimeSlot[]>(() => {
    if (!rangeStartDate) return [];
    const effectiveEnd =
      rangeEndDate && rangeEndDate >= rangeStartDate ? rangeEndDate : rangeStartDate;
    const dates = expandDatesBetween(rangeStartDate, effectiveEnd, rangeFilter, 45);

    return dates.map((d) => ({
      date: d,
      prepStart: timeStart,
      timeStart,
      timeEnd,
      teardownEnd: timeEnd,
    }));
  }, [rangeStartDate, rangeEndDate, rangeFilter, timeStart, timeEnd]);

  const conflictedLocationIds = useMemo(() => {
    if (computedTimeSlots.length === 0) return new Set<string>();
    const allIds = EVENT_LOCATIONS.map((l) => l.id);
    const conflicts = detectConflictsAgainstList(existingSlots, allIds, computedTimeSlots);
    return new Set(conflicts.map((c) => c.locationId));
  }, [existingSlots, computedTimeSlots]);

  const localConflicts = useMemo<SlotConflict[]>(() => {
    if (selectedLocationIds.length === 0 || computedTimeSlots.length === 0) return [];
    return detectConflictsAgainstList(existingSlots, selectedLocationIds, computedTimeSlots);
  }, [existingSlots, selectedLocationIds, computedTimeSlots]);

  const workingDaysLead = useMemo(() => {
    if (computedTimeSlots.length === 0) return null;
    const earliest = [...computedTimeSlots].map((s) => s.date).sort()[0];
    return countWorkingDaysBetween(todayIso, earliest);
  }, [computedTimeSlots, todayIso]);

  const minWorkingDays = portalConfig.eventPortal.minWorkingDays ?? 10;
  const isUnderTenWorkingDays = workingDaysLead !== null && workingDaysLead < minWorkingDays;

  const filteredLocations = useMemo(
    () =>
      EVENT_LOCATIONS.filter(
        (l) =>
          l.spaceCategory === spaceCategory &&
          !portalConfig.eventPortal.disabledLocationIds.includes(l.id)
      ),
    [spaceCategory, portalConfig.eventPortal.disabledLocationIds]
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
      setErrorMsg('Vui lòng điền đầy đủ các trường thông tin bắt buộc có dấu (*), bao gồm SĐT và Email liên hệ.');
      return;
    }

    const phoneDigits = contactPhone.replace(/\D/g, '');
    if (phoneDigits.length < 8 || phoneDigits.length > 15) {
      setErrorMsg('Số điện thoại liên hệ chưa hợp lệ (cần từ 8 đến 15 chữ số để hệ thống tạo mã tra cứu).');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      setErrorMsg('Địa chỉ Email liên hệ chưa đúng định dạng (VD: sukien@congty.vn).');
      return;
    }

    if (!sameSupervisorAsContact) {
      const supDigits = supervisorPhone.replace(/\D/g, '');
      if (!supervisorName.trim() || supDigits.length < 8 || supDigits.length > 15) {
        setErrorMsg('Vui lòng nhập đầy đủ Họ tên và SĐT hợp lệ (8–15 số) của Nhân sự giám sát tại trường.');
        return;
      }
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

    if (!timeStart || !timeEnd || timeStart >= timeEnd) {
      setErrorMsg('Khung giờ chưa hợp lệ: Cần đảm bảo Giờ bắt đầu nhỏ hơn Giờ kết thúc.');
      return;
    }

    if (!portalConfig.eventPortal.registrationOpen) {
      setErrorMsg(
        portalConfig.eventPortal.closedNotice ||
          'Cổng đăng ký mặt bằng sự kiện đang tạm ngưng tiếp nhận hồ sơ.'
      );
      return;
    }

    if (isUnderTenWorkingDays && config.tenDayRuleMode === 'strict') {
      setErrorMsg(
        `Hồ sơ tổ chức sự kiện tại sân trường cần nộp trước tối thiểu ${minWorkingDays} ngày làm việc (hiện chỉ còn ${workingDaysLead} ngày làm việc).`
      );
      return;
    }

    if (localConflicts.length > 0) {
      setErrorMsg(
        'Vị trí và ngày bạn chọn đã có đơn vị giữ chỗ / đã duyệt. Hệ thống không tiếp nhận nộp trùng lịch.'
      );
      return;
    }

    if (scanDeliveryMethod === 'drive') {
      const normalizedDrive = sanitizePublicHttpUrl(scanDriveUrl);
      if (!normalizedDrive) {
        setErrorMsg(
          'Vui lòng dán đường link Google Drive công khai hợp lệ (https://...) chứa bộ hồ sơ scan, hoặc chuyển sang hình thức Gửi bản scan qua Email ICC.'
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
        const first = liveCheck.conflicts[0];
        setErrorMsg(
          isPubliclyVisibleSlot(first)
            ? `Vị trí ${first.locationName} ngày ${formatDisplayDate(first.date)} vừa có lịch (${first.companyName}). Vui lòng chọn vị trí hoặc ngày khác.`
            : `Vị trí ${first.locationName} ngày ${formatDisplayDate(first.date)} hiện đã có hồ sơ khác đăng ký trước (đang chờ ICC xử lý). Vui lòng chọn vị trí hoặc ngày khác.`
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
      const sanitizedDrive =
        scanDeliveryMethod === 'drive' ? sanitizePublicHttpUrl(scanDriveUrl) : '';

      const res = await createEventRegistration({
        companyName: companyName.trim(),
        companyAddress: companyAddress.trim(),
        taxCode: '',
        eventTitle: eventTitle.trim(),
        organizerType,
        spaceCategory,
        setupFormat,
        locationIds: selectedLocationIds,
        timeSlots: computedTimeSlots,
        contactName: contactName.trim(),
        contactTitle: '',
        contactPhone: contactPhone.trim(),
        contactEmail: contactEmail.trim(),
        representativeCccd: sameSupervisorAsContact ? '' : supervisorCccd.trim(),
        representativePermanentAddress: '',
        supervisorName: sameSupervisorAsContact
          ? contactName.trim()
          : (supervisorName || contactName).trim(),
        supervisorCccd: sameSupervisorAsContact ? '' : supervisorCccd.trim(),
        supervisorPhone: sameSupervisorAsContact
          ? contactPhone.trim()
          : (supervisorPhone || contactPhone).trim(),
        programContent: programContent.trim(),
        areaSize: SETUP_FORMAT_LABELS[setupFormat],
        staffCount: Math.max(cleanStaff.length, 1),
        staffMale: 0,
        staffFemale: 0,
        needsConstructionOrPower: needsConstructionOrPower || isBoothOrBackdrop,
        hasSamplingFood: samplingFood || samplingCosmetics,
        samplingCosmetics,
        samplingFood,
        scanDeliveryMethod,
        scanDriveUrl: sanitizedDrive,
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
        setEmailStatusMsg(
          'Hồ sơ đã được ghi nhận trực tiếp trên hệ thống tiếp nhận sự kiện ICC. Vui lòng lưu SĐT hoặc mã hồ sơ bên trên để tra cứu tiến độ.'
        );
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
            <div className="ev-shell-header-clean">
              <div>
                <h1 className="ev-page-title">Tiếp nhận Hồ sơ Sự kiện Thành công</h1>
              </div>
            </div>
            <div className="ev-body">
              <div className="ev-alert ev-alert-success">
                <strong>Đăng ký giữ chỗ &amp; nộp hồ sơ thành công.</strong>
                <div style={{ marginTop: 8, lineHeight: 1.55 }}>
                  Khi cần xem lại tiến độ duyệt, Quý đơn vị chỉ cần nhập{' '}
                  <strong>SĐT đã đăng ký{submittedPhone ? ` (${submittedPhone})` : ''}</strong> vào ô tìm kiếm tại trang Lịch mặt bằng
                  {' '}(mã phiếu tham chiếu: <strong>{submittedRef}</strong>).
                </div>
              </div>

              <div className="ev-alert ev-alert-info" style={{ marginTop: 10 }}>
                <strong>Hồ sơ bản scan ({requiredScanDocs.length} mục) &amp; bước tiếp theo:</strong>
                <ul className="ev-doc-checklist-compact" style={{ marginTop: 6, marginBottom: 8 }}>
                  {requiredScanDocs.map((docItem) => (
                    <li key={docItem.key}>{docItem.label}</li>
                  ))}
                </ul>
                {scanDeliveryMethod === 'drive' && scanDriveUrl.trim() ? (
                  <div>
                    Hệ thống đã ghi nhận link Google Drive công khai:{' '}
                    <a
                      href={sanitizePublicHttpUrl(scanDriveUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: '#1d4ed8', fontWeight: 600, wordBreak: 'break-all' }}
                    >
                      {sanitizePublicHttpUrl(scanDriveUrl)}
                    </a>
                  </div>
                ) : (
                  <div>
                    Vui lòng gửi toàn bộ bản scan qua Email{' '}
                    <strong>{config.hotlineEmail}</strong> với tiêu đề{' '}
                    <code>[Hồ sơ mặt bằng - {companyName.trim() || submittedRef}]</code>.
                  </div>
                )}
              </div>

              {emailStatusMsg && <p style={{ fontSize: 13, color: '#334155' }}>{emailStatusMsg}</p>}
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
                <Link
                  href={`/su-kien/?ref=${encodeURIComponent(submittedRef)}`}
                  className="ev-btn ev-btn-primary"
                >
                  Theo dõi tiến độ hồ sơ ngay
                </Link>
                {scanDeliveryMethod === 'email' && (
                  <button
                    type="button"
                    className="ev-btn"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(config.hotlineEmail);
                        appNotify.toast.success(`Đã sao chép Email ICC: ${config.hotlineEmail}`);
                      } catch {
                        appNotify.toast.info(`Email ICC: ${config.hotlineEmail}`);
                      }
                    }}
                  >
                    Sao chép Email ICC
                  </button>
                )}
                <Link href="/su-kien/" className="ev-btn">
                  Xem Bảng lịch mặt bằng
                </Link>
                <a
                  href={portalConfig.eventPortal.driveFolderUrl || ICC_EVENT_DRIVE_FOLDER_URL}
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
        <div className="ev-shell">
          <div className="ev-ws-head">
            <div className="ev-ws-titlebar">
              <div className="ev-ws-doc-id">
                <span className="ev-ws-doc-icon" aria-hidden="true">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="8" y1="13" x2="16" y2="13" />
                    <line x1="8" y1="17" x2="13" y2="17" />
                  </svg>
                </span>
                <h1 className="ev-page-title">Phiếu Đăng ký Đặt bàn / Booth</h1>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="ev-btn ev-ws-back-btn"
                  onClick={() => appNotify.openHelpCenter('guide')}
                >
                  Hướng dẫn điền phiếu
                </button>
                <Link href="/su-kien/" className="ev-btn ev-ws-back-btn">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path d="M19 12H5" />
                    <path d="m12 19-7-7 7-7" />
                  </svg>
                  <span>Quay lại Lịch mặt bằng</span>
                </Link>
              </div>
            </div>
          </div>

          <div className="ev-body">
            {!portalConfig.eventPortal.registrationOpen ? (
              <div className="ev-alert ev-alert-warn">
                <strong>Thông báo tạm ngưng tiếp nhận đăng ký Sự kiện:</strong>{' '}
                {portalConfig.eventPortal.closedNotice}
                <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Link href="/su-kien/" className="ev-btn ev-btn-sm">
                    Xem Bảng lịch mặt bằng
                  </Link>
                </div>
              </div>
            ) : (
            <form onSubmit={handleReviewBeforeSubmit} noValidate>
          <input
            type="text"
            name="icc_website_hp"
            tabIndex={-1}
            autoComplete="new-password"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            style={{ position: 'absolute', left: '-9999px', width: 1, height: 1 }}
            aria-hidden="true"
          />

          <div className="ev-form-layout">
            <div>
              {restoredDraftNotice && (
                <div className="ev-draft-bar" role="status">
                  <span>Đã khôi phục nội dung đang nhập trước đó từ trình duyệt này.</span>
                  <button
                    type="button"
                    className="ev-link-btn ev-link-btn-danger"
                    onClick={handleResetDraft}
                  >
                    Xóa nháp / Nhập mới
                  </button>
                </div>
              )}

              {errorMsg && <div className="ev-alert ev-alert-danger">{errorMsg}</div>}

              {localConflicts.length > 0 && (
                <div className="ev-alert ev-alert-danger">
                  <strong>Khung giờ / vị trí đã có lịch đăng ký trước:</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                    {localConflicts.map((c) => (
                      <li key={`${c.locationId}_${c.date}_${c.refCode}`}>
                        {c.locationName} ngày {formatDisplayDate(c.date)} ({c.timeStart}–{c.timeEnd}):{' '}
                        {isPubliclyVisibleSlot(c) ? (
                          <>
                            <strong>{c.companyName}</strong> [{STATUS_LABELS[c.status]}]
                          </>
                        ) : (
                          <span>Đã có hồ sơ khác đăng ký trước (đang chờ ICC rà soát)</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {isUnderTenWorkingDays && (
                <div className={`ev-alert ${config.tenDayRuleMode === 'strict' ? 'ev-alert-danger' : 'ev-alert-warn'}`}>
                  <strong>Lưu ý thời hạn nộp hồ sơ:</strong> Hồ sơ sự kiện sân trường cần gửi trước tối thiểu <strong>{minWorkingDays} ngày làm việc</strong> (hiện còn <strong>{workingDaysLead}</strong> ngày làm việc).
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
                      {organizerType === 'internal_unit' || organizerType === 'school_event'
                        ? 'Tên Khoa / Viện / Trung tâm IUH'
                        : 'Tên Công ty / Đơn vị thực hiện'}{' '}
                      <span className="ev-req">*</span>
                    </label>
                    {organizerType === 'internal_unit' || organizerType === 'school_event' ? (
                      <IuhUnitSelect
                        value={companyName}
                        placeholder="-- Chọn Khoa / Viện / Trung tâm IUH --"
                        customPlaceholder="Nhập tên đơn vị phối hợp khác..."
                        onChangeUnit={(name) => setCompanyName(name)}
                        required
                      />
                    ) : (
                      <input
                        type="text"
                        className="ev-input"
                        required
                        placeholder="VD: Công ty TNHH ABC / Ngân hàng..."
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                      />
                    )}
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
                      Email liên hệ <span className="ev-req">*</span>
                    </label>
                    <input
                      type="email"
                      className="ev-input"
                      required
                      placeholder="VD: sukien@congty.vn"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                    />
                    <span style={{ fontSize: 11.5, color: '#64748b' }}>
                      Nhận email xác nhận tiếp nhận và thông báo kết quả duyệt từ ICC.
                    </span>
                  </div>
                </div>

                <div style={{ marginTop: 12 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#334155', cursor: 'pointer', fontWeight: 500 }}>
                    <input
                      type="checkbox"
                      checked={sameSupervisorAsContact}
                      onChange={(e) => setSameSupervisorAsContact(e.target.checked)}
                    />
                    <span>Người giám sát hiện trường là người liên hệ ở trên</span>
                  </label>
                  {!sameSupervisorAsContact && (
                    <div className="ev-subcard-box">
                      <div className="ev-grid-3">
                        <div className="ev-field">
                          <label className="ev-label">Nhân sự giám sát tại trường</label>
                          <input
                            type="text"
                            className="ev-input"
                            placeholder="Nhập họ tên người trực"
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
                    </div>
                  )}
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
                    <div className="ev-seg-soft" style={{ width: 'fit-content' }}>
                      <button
                        type="button"
                        className={`ev-seg-soft-btn ${spaceCategory === 'ban_booth' ? 'active' : ''}`}
                        onClick={() => {
                          setSpaceCategory('ban_booth');
                          setSelectedLocationIds([]);
                          setSetupFormat('ban_12x20');
                        }}
                      >
                        Bàn / Booth (12)
                      </button>
                      <button
                        type="button"
                        className={`ev-seg-soft-btn ${spaceCategory === 'backdrop' ? 'active' : ''}`}
                        onClick={() => {
                          setSpaceCategory('backdrop');
                          setSelectedLocationIds([]);
                          setSetupFormat('backdrop');
                        }}
                      >
                        Backdrop (10)
                      </button>
                    </div>
                  </div>
                  {spaceCategory === 'ban_booth' && (
                    <div className="ev-field">
                      <label className="ev-label">Hình thức đặt</label>
                      <div className="ev-seg-soft" style={{ width: 'fit-content' }}>
                        <button
                          type="button"
                          className={`ev-seg-soft-btn ${setupFormat === 'ban_12x20' ? 'active' : ''}`}
                          onClick={() => setSetupFormat('ban_12x20')}
                        >
                          Đặt bàn
                        </button>
                        <button
                          type="button"
                          className={`ev-seg-soft-btn ${setupFormat !== 'ban_12x20' ? 'active' : ''}`}
                          onClick={() => setSetupFormat('booth_3x3')}
                        >
                          Đặt Booth
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <label className="ev-label" style={{ display: 'block', marginBottom: 6 }}>
                  Chọn vị trí đề xuất <span className="ev-req">*</span>
                </label>
                <div className="ev-loc-grid" style={{ marginBottom: 14 }}>
                  {filteredLocations.map((loc) => {
                    const checked = selectedLocationIds.includes(loc.id);
                    const hasConflict = conflictedLocationIds.has(loc.id);
                    const displayTitle = loc.id === 'nvd' ? 'NVD' : loc.name;
                    return (
                      <label
                        key={loc.id}
                        className={`ev-loc-item ${checked ? 'selected' : ''} ${hasConflict ? 'has-conflict' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleLocation(loc.id)}
                          style={{ marginTop: 2 }}
                        />
                        <div className="ev-loc-item-body">
                          <div className="ev-loc-item-head">
                            <span className="ev-loc-item-name">{displayTitle}</span>
                            {hasConflict && (
                              <span className="ev-loc-conflict-tag">Trùng lịch</span>
                            )}
                          </div>
                          <div className="ev-loc-item-rule">{loc.capacityRule}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>

                <div className="ev-grid-3" style={{ marginBottom: 12 }}>
                  <div className="ev-field">
                    <label className="ev-label">
                      Từ ngày <span className="ev-req">*</span>
                    </label>
                    <input
                      type="date"
                      min={todayIso}
                      className="ev-input"
                      value={rangeStartDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRangeStartDate(val);
                        if (!val) {
                          setRangeEndDate('');
                        } else if (!rangeEndDate || rangeEndDate < val) {
                          setRangeEndDate(val);
                        }
                      }}
                    />
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">
                      Đến ngày <span className="ev-req">*</span>
                    </label>
                    <input
                      type="date"
                      min={rangeStartDate || todayIso}
                      className="ev-input"
                      value={rangeEndDate}
                      onChange={(e) => setRangeEndDate(e.target.value)}
                    />
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">Ngày áp dụng</label>
                    <select
                      className="ev-select"
                      value={rangeFilter}
                      onChange={(e) => setRangeFilter(e.target.value as 'all' | 'weekdays' | 'weekends')}
                    >
                      <option value="all">Tất cả các ngày trong chuỗi</option>
                      <option value="weekdays">Chỉ Thứ Hai – Thứ Sáu</option>
                      <option value="weekends">Chỉ Thứ Bảy &amp; Chủ Nhật</option>
                    </select>
                  </div>
                </div>

                <div className="ev-grid-2">
                  <div className="ev-field">
                    <label className="ev-label">
                      Thời gian bắt đầu <span className="ev-req">*</span>
                    </label>
                    <input
                      type="time"
                      className="ev-input"
                      value={timeStart}
                      onChange={(e) => setTimeStart(e.target.value)}
                    />
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">
                      Thời gian kết thúc <span className="ev-req">*</span>
                    </label>
                    <input
                      type="time"
                      className="ev-input"
                      value={timeEnd}
                      onChange={(e) => setTimeEnd(e.target.value)}
                    />
                  </div>
                </div>
              </section>
              </RevealSection>

              {/* PHẦN 3 */}
              <RevealSection delayMs={90}>
              <section className="ev-section-card">
                <h2 className="ev-section-title">3. Nội dung Chương trình &amp; Hồ sơ Bản scan</h2>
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
                    placeholder="Mô tả ngắn gọn hoạt động chính, phát mẫu dùng thử (nếu có)..."
                    value={programContent}
                    onChange={(e) => setProgramContent(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12, fontSize: 13 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={samplingCosmetics}
                      onChange={(e) => setSamplingCosmetics(e.target.checked)}
                    />
                    <span>
                      Có phát sản phẩm dùng thử là <strong>Hóa mỹ phẩm</strong>{' '}
                      <span style={{ color: '#64748b' }}>(cần Bản công bố &amp; Kiểm định chất lượng)</span>
                    </span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={samplingFood}
                      onChange={(e) => setSamplingFood(e.target.checked)}
                    />
                    <span>
                      Có phát sản phẩm dùng thử là <strong>Đồ ăn / Thức uống</strong>{' '}
                      <span style={{ color: '#64748b' }}>(cần Bản công bố &amp; Kiểm định an toàn thực phẩm)</span>
                    </span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={needsConstructionOrPower}
                      onChange={(e) => setNeedsConstructionOrPower(e.target.checked)}
                    />
                    <span>Có lắp dựng thi công, đấu nối nguồn điện hoặc đưa xe vận chuyển vào trường</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={hasCommunicationPlan}
                      onChange={(e) => setHasCommunicationPlan(e.target.checked)}
                    />
                    <span>Có treo băng rôn / standee hoặc đề nghị hỗ trợ truyền thông sự kiện</span>
                  </label>
                </div>

                {(samplingCosmetics || samplingFood) && (
                  <div className="ev-field" style={{ marginBottom: 12 }}>
                    <label className="ev-label">Chi tiết sản phẩm phát mẫu dùng thử</label>
                    <input
                      type="text"
                      className="ev-input"
                      placeholder="VD: Tên sản phẩm, số lượng phát mẫu dự kiến..."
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

                {/* Bộ hồ sơ bản scan cần gửi (tự động theo Đặt bàn / Booth & Sản phẩm dùng thử) */}
                <div className="ev-subcard-box" style={{ marginTop: 4, marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 13, color: '#0f172a' }}>
                      Bộ hồ sơ bản scan cần gửi ({isBoothOrBackdrop ? 'Nhóm Đặt Booth / Backdrop' : 'Nhóm Đặt bàn'})
                    </strong>
                    <a
                      href={portalConfig.eventPortal.driveFolderUrl || ICC_EVENT_DRIVE_FOLDER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ev-link-btn"
                      style={{ textDecoration: 'none' }}
                    >
                      Tải biểu mẫu chuẩn (Drive ICC)
                    </a>
                  </div>
                  <ul className="ev-doc-checklist">
                    {requiredScanDocs.map((docItem) => (
                      <li key={docItem.key}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        <span>{docItem.label}</span>
                      </li>
                    ))}
                  </ul>

                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
                    <label className="ev-label" style={{ display: 'block', marginBottom: 6 }}>
                      Hình thức gửi bản scan <span className="ev-req">*</span>
                    </label>
                    <div className="ev-seg-soft" style={{ width: 'fit-content', marginBottom: 10 }}>
                      <button
                        type="button"
                        className={`ev-seg-soft-btn ${scanDeliveryMethod === 'drive' ? 'active' : ''}`}
                        onClick={() => setScanDeliveryMethod('drive')}
                      >
                        Link Google Drive công khai
                      </button>
                      <button
                        type="button"
                        className={`ev-seg-soft-btn ${scanDeliveryMethod === 'email' ? 'active' : ''}`}
                        onClick={() => setScanDeliveryMethod('email')}
                      >
                        Gửi bản scan qua Email ICC
                      </button>
                    </div>

                    {scanDeliveryMethod === 'drive' ? (
                      <div className="ev-field">
                        <input
                          type="url"
                          className="ev-input"
                          placeholder="Dán link Google Drive công khai chứa toàn bộ bản scan (https://drive.google.com/...)"
                          value={scanDriveUrl}
                          onChange={(e) => setScanDriveUrl(e.target.value)}
                        />
                        <span style={{ fontSize: 11.5, color: '#64748b' }}>
                          Vui lòng bật quyền xem &ldquo;Bất kỳ ai có đường liên kết&rdquo; để ICC kiểm tra nhanh ngay trên phiếu.
                        </span>
                      </div>
                    ) : (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          flexWrap: 'wrap',
                          background: '#ffffff',
                          border: '1px solid #cbd5e1',
                          borderRadius: 6,
                          padding: '9px 12px',
                          fontSize: 12.5,
                          color: '#334155',
                        }}
                      >
                        <div>
                          Gửi tất cả bản scan về <strong>{config.hotlineEmail}</strong> (tiêu đề gợi ý:{' '}
                          <code>[Hồ sơ mặt bằng - {companyName.trim() || 'Tên đơn vị'}]</code>).
                        </div>
                        <button
                          type="button"
                          className="ev-link-btn"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(config.hotlineEmail);
                              appNotify.toast.success(`Đã sao chép Email ICC: ${config.hotlineEmail}`);
                            } catch {
                              appNotify.toast.info(`Email ICC: ${config.hotlineEmail}`);
                            }
                          }}
                        >
                          Sao chép Email
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Nhân sự & Thiết bị nhập nhanh trực tiếp (hoàn toàn tùy chọn vì đã gửi bản scan) */}
                {!(
                  showOptionalLogistics ||
                  staffList.some((s) => s.fullName.trim() || s.cccd.trim()) ||
                  equipmentList.length > 0
                ) ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      flexWrap: 'wrap',
                      padding: '9px 12px',
                      border: '1px dashed #cbd5e1',
                      borderRadius: 6,
                      background: '#ffffff',
                      marginBottom: 12,
                      fontSize: 12.5,
                      color: '#475569',
                    }}
                  >
                    <span>Nếu chưa kịp đính kèm file Danh sách nhân sự / thiết bị, có thể nhập nhanh trực tiếp tại đây (tùy chọn).</span>
                    <button
                      type="button"
                      className="ev-link-btn"
                      onClick={() => setShowOptionalLogistics(true)}
                    >
                      + Nhập nhanh nhân sự / thiết bị
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Bảng Nhân sự */}
                    <div style={{ marginBottom: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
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
                                <td data-label="Họ và tên">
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
                                <td data-label="Số CCCD">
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
                                <td data-label="Vai trò">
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
                                <td data-label="Ghi chú ngày trực">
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
                                <td className="ev-mini-table-action">
                                  {staffList.length > 1 && (
                                    <button
                                      type="button"
                                      className="ev-link-btn ev-link-btn-danger"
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
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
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
                                  <td data-label="Tên thiết bị / Xe">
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
                                  <td data-label="Đơn vị tính">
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
                                  <td data-label="Số lượng">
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
                                  <td className="ev-mini-table-action">
                                    <button
                                      type="button"
                                      className="ev-link-btn ev-link-btn-danger"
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
                  </>
                )}

                <div className="ev-field">
                  <label className="ev-label">Yêu cầu phối hợp / Ghi chú bổ sung (nếu có)</label>
                  <input
                    type="text"
                    className="ev-input"
                    placeholder="Ghi chú thêm cho Trung tâm Thông tin - Truyền thông (nếu có)..."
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

            {/* CỘT PHẢI: TÓM TẮT & HỒ SƠ SCAN CẦN NỘP */}
            <aside className="ev-side-sticky">
              <div className="ev-section-card" style={{ marginBottom: 0 }}>
                <h3 className="ev-section-title">Tóm tắt giữ chỗ hiện tại</h3>
                <div style={{ fontSize: 12.5, color: '#334155', lineHeight: 1.6 }}>
                  <div>
                    <strong>Hình thức:</strong> {SETUP_FORMAT_LABELS[setupFormat]}
                  </div>
                  <div style={{ marginTop: 4 }}>
                    <strong>Vị trí đã chọn ({selectedLocationIds.length}):</strong>{' '}
                    {selectedLocationIds.length > 0
                      ? selectedLocationIds.map(getLocationName).join(', ')
                      : 'Chưa chọn'}
                  </div>
                  <div style={{ marginTop: 4 }}>
                    <strong>Số ngày tổ chức:</strong> {computedTimeSlots.length} ngày
                  </div>
                  {computedTimeSlots.length > 0 && (
                    <div style={{ marginTop: 4, color: '#475569' }}>
                      {computedTimeSlots.slice(0, 4).map((s) => (
                        <div key={s.date}>
                          - {formatWeekdayVi(s.date)} {formatDisplayDate(s.date)} ({s.timeStart}–{s.timeEnd})
                        </div>
                      ))}
                      {computedTimeSlots.length > 4 && (
                        <div>... và {computedTimeSlots.length - 4} ngày khác</div>
                      )}
                    </div>
                  )}
                  <div style={{ marginTop: 6 }}>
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
                  {isUnderTenWorkingDays && (
                    <div style={{ marginTop: 6, color: '#b45309', fontWeight: 600 }}>
                      Lưu ý: Nộp trước {workingDaysLead} ngày làm việc (khuyến nghị tối thiểu {minWorkingDays} ngày).
                    </div>
                  )}
                  {(isBoothOrBackdrop || needsConstructionOrPower) && (
                    <div style={{ marginTop: 6, color: '#1d4ed8', fontWeight: 600 }}>
                      Hồ sơ áp dụng Biên bản phối hợp 3 bên (KTX - Dịch vụ - ICC) và cần bản scan Cam kết an toàn thi công.
                    </div>
                  )}
                  {isOverMaxRangeDays && (
                    <div style={{ marginTop: 6, color: '#b45309', fontWeight: 600 }}>
                      Chuỗi ngày đăng ký được giới hạn tối đa 45 ngày/lần gửi. Các ngày vượt mốc 45 sẽ cần tách phiếu riêng.
                    </div>
                  )}
                </div>
              </div>

              <div className="ev-section-card" style={{ marginBottom: 0 }}>
                <h3 className="ev-section-title">Hồ sơ bản scan cần nộp ({requiredScanDocs.length})</h3>
                <ul className="ev-doc-checklist-compact">
                  {requiredScanDocs.map((docItem) => (
                    <li key={docItem.key}>{docItem.label}</li>
                  ))}
                </ul>
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #f1f5f9', fontSize: 12, color: '#475569' }}>
                  <div style={{ marginBottom: 8 }}>
                    Nộp qua <strong>Drive công khai</strong> hoặc gửi Email{' '}
                    <strong>{config.hotlineEmail}</strong>.
                  </div>
                  <a
                    href={portalConfig.eventPortal.driveFolderUrl || ICC_EVENT_DRIVE_FOLDER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ev-btn"
                    style={{ width: '100%' }}
                  >
                    Mở thư mục Hồ sơ mẫu (Drive)
                  </a>
                </div>
              </div>
            </aside>
          </div>
        </form>
            )}
          </div>
        </div>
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
              <p><strong>Hình thức:</strong> {SETUP_FORMAT_LABELS[setupFormat]}</p>
              <p><strong>Liên hệ:</strong> {contactName} — {contactPhone}{contactEmail.trim() ? ` (${contactEmail.trim()})` : ''}</p>
              <p><strong>Vị trí:</strong> {selectedLocationIds.map(getLocationName).join(', ')}</p>
              <p>
                <strong>Thời gian ({computedTimeSlots.length} ngày):</strong>{' '}
                {computedTimeSlots
                  .map((s) => `${formatDisplayDate(s.date)} (${s.timeStart}–${s.timeEnd})`)
                  .join('; ')}
              </p>
              <p>
                <strong>Gửi bộ hồ sơ scan ({requiredScanDocs.length} mục):</strong>{' '}
                {scanDeliveryMethod === 'drive'
                  ? `Qua Drive công khai (${sanitizePublicHttpUrl(scanDriveUrl)})`
                  : `Qua Email ICC (${config.hotlineEmail})`}
              </p>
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
