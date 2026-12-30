'use client';

import '../su-kien.css';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import TurnstileWidget, {
  verifyTurnstileBeforeSubmit,
  type TurnstileWidgetRef,
} from '@/app/components/TurnstileWidget';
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
import { formatDisplayDate, getLocationName, getRequiredScanDocuments, getTodayIso, isPubliclyVisibleSlot, sanitizePublicHttpUrl, EVENT_LOCATIONS, ICC_EVENT_DRIVE_FOLDER_URL, SETUP_FORMAT_LABELS, STATUS_LABELS, countWorkingDaysBetween, expandDatesBetween, formatWeekdayVi } from '@/lib/event-booking-constants';
import { useClientTodayIso } from '@/app/hooks/useClientTodayIso';
import {
  checkClientSubmitRateLimit,
  createEventRegistration,
  detectConflictsAgainstList,
  findLiveConflictsForSlots,
  subscribePublicEventSlotsWithFallback,
} from '@/lib/event-booking-service';
import type {
  EventOrganizerType,
  EventPublicSlotRecord,
  EventSetupFormat,
  EventSpaceCategory,
  EventTimeSlot,
  SlotConflict,
} from '@/lib/event-booking-types';

const DRAFT_STORAGE_KEY = 'icc_event_registration_draft_v1';
const IUH_DEFAULT_ADDRESS = 'Trường ĐH Công nghiệp TP.HCM (12 Nguyễn Văn Bảo, P. Hạnh Thông, TP.HCM)';

function RegistrationFormContent() {
  const searchParams = useSearchParams();
  const todayIso = useClientTodayIso();
  const prefillDate = searchParams.get('date') || '';
  const prefillLoc = searchParams.get('loc') || '';

  const [portalConfig, setPortalConfig] = useState<SitePortalConfig>(DEFAULT_SITE_PORTAL_CONFIG);
  const [existingSlots, setExistingSlots] = useState<EventPublicSlotRecord[]>([]);

  // 1. Đơn vị & người phụ trách
  const [organizerType, setOrganizerType] = useState<EventOrganizerType>('business');
  const [companyName, setCompanyName] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');

  // 2. Mặt bằng & thời gian (chỉ còn 1 chế độ chuỗi ngày bao hàm cả chọn 1 ngày + Bắt đầu / Kết thúc)
  const [activeSpaceTab, setActiveSpaceTab] = useState<EventSpaceCategory>(() =>
    EVENT_LOCATIONS.find((l) => l.id === prefillLoc)?.spaceCategory === 'backdrop'
      ? 'backdrop'
      : 'ban_booth'
  );
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>(() =>
    EVENT_LOCATIONS.some((l) => l.id === prefillLoc) ? [prefillLoc] : []
  );

  const selectedLocationSpecs = useMemo(
    () =>
      selectedLocationIds
        .map((id) => EVENT_LOCATIONS.find((l) => l.id === id))
        .filter((l): l is NonNullable<typeof l> => Boolean(l)),
    [selectedLocationIds]
  );

  const hasBackdropSelected = selectedLocationSpecs.some((l) => l.spaceCategory === 'backdrop');
  const hasBanBoothSelected = selectedLocationSpecs.some((l) => l.spaceCategory === 'ban_booth');
  const banBoothSelectedCount = selectedLocationSpecs.filter((l) => l.spaceCategory === 'ban_booth').length;
  const backdropSelectedCount = selectedLocationSpecs.filter((l) => l.spaceCategory === 'backdrop').length;

  const spaceCategory: EventSpaceCategory =
    hasBackdropSelected && !hasBanBoothSelected ? 'backdrop' : 'ban_booth';

  const setupFormat: EventSetupFormat = useMemo(() => {
    if (hasBackdropSelected && hasBanBoothSelected) return 'ket_hop';
    if (hasBackdropSelected) return 'backdrop';
    if (selectedLocationIds.some((id) => id === 'nha_e_thang_cuon' || id === 'sk_a7' || id === 'sk_e4')) {
      return 'booth_3x3';
    }
    return 'ban_12x20';
  }, [hasBackdropSelected, hasBanBoothSelected, selectedLocationIds]);

  const initialDate = /^\d{4}-\d{2}-\d{2}$/.test(prefillDate) ? prefillDate : '';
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
  const [scanDriveUrl, setScanDriveUrl] = useState('');
  const [notes, setNotes] = useState('');

  // Anti-spam & xác nhận
  const [agreedRules, setAgreedRules] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const captchaRef = useRef<TurnstileWidgetRef>(null);

  // UI states
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [restoredDraftNotice, setRestoredDraftNotice] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [submittedPhone, setSubmittedPhone] = useState('');
  const appNotify = useAppNotify();

  useEffect(() => {
    const unsubPortal = subscribeSitePortalConfig(setPortalConfig);

    const unsub = subscribePublicEventSlotsWithFallback(
      (items) => {
        setExistingSlots(items);
      },
      { minDate: getTodayIso(), maxItems: 120 }
    );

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
          if (d.eventTitle) setEventTitle(d.eventTitle);
          if (d.programContent) setProgramContent(d.programContent);
          if (typeof d.samplingCosmetics === 'boolean') setSamplingCosmetics(d.samplingCosmetics);
          if (typeof d.samplingFood === 'boolean') setSamplingFood(d.samplingFood);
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
          if (!prefillLoc && Array.isArray(d.selectedLocationIds) && d.selectedLocationIds.length > 0) {
            const validIds = d.selectedLocationIds.filter((id: unknown): id is string =>
              typeof id === 'string' && EVENT_LOCATIONS.some((l) => l.id === id)
            );
            if (validIds.length > 0) {
              setSelectedLocationIds(validIds);
              const specs = validIds
                .map((id: string) => EVENT_LOCATIONS.find((l) => l.id === id))
                .filter((l: (typeof EVENT_LOCATIONS)[number] | undefined): l is (typeof EVENT_LOCATIONS)[number] => Boolean(l));
              if (specs.some((l: (typeof EVENT_LOCATIONS)[number]) => l.spaceCategory === 'backdrop') &&
                  !specs.some((l: (typeof EVENT_LOCATIONS)[number]) => l.spaceCategory === 'ban_booth')) {
                setActiveSpaceTab('backdrop');
              }
            }
          }
          if (!prefillDate && typeof d.rangeStartDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.rangeStartDate)) {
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
  }, [prefillDate, prefillLoc]);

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
            scanDriveUrl,
            notes,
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
    scanDriveUrl,
    notes,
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
    setScanDriveUrl('');
    setNotes('');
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
    if (!todayIso || computedTimeSlots.length === 0) return null;
    const earliest = [...computedTimeSlots].map((s) => s.date).sort()[0];
    return countWorkingDaysBetween(todayIso, earliest);
  }, [computedTimeSlots, todayIso]);

  const minWorkingDays = portalConfig.eventPortal.minWorkingDays ?? 10;
  const isUnderTenWorkingDays = workingDaysLead !== null && workingDaysLead < minWorkingDays;

  const banBoothLocations = useMemo(
    () =>
      EVENT_LOCATIONS.filter(
        (l) =>
          l.spaceCategory === 'ban_booth' &&
          !portalConfig.eventPortal.disabledLocationIds.includes(l.id)
      ),
    [portalConfig.eventPortal.disabledLocationIds]
  );

  const backdropLocations = useMemo(
    () =>
      EVENT_LOCATIONS.filter(
        (l) =>
          l.spaceCategory === 'backdrop' &&
          !portalConfig.eventPortal.disabledLocationIds.includes(l.id)
      ),
    [portalConfig.eventPortal.disabledLocationIds]
  );

  const isLecturerOrganizer = organizerType === 'individual_lecturer';
  const isInternalOrganizer =
    organizerType === 'internal_unit' ||
    organizerType === 'school_event' ||
    organizerType === 'individual_lecturer';

  const handleOrganizerTypeChange = (nextType: EventOrganizerType) => {
    const wasInternal =
      organizerType === 'internal_unit' ||
      organizerType === 'school_event' ||
      organizerType === 'individual_lecturer';
    const nextIsInternal =
      nextType === 'internal_unit' ||
      nextType === 'school_event' ||
      nextType === 'individual_lecturer';

    setOrganizerType(nextType);

    if (wasInternal !== nextIsInternal) {
      setCompanyName('');
      if (nextIsInternal) {
        if (!companyAddress.trim()) {
          setCompanyAddress(IUH_DEFAULT_ADDRESS);
        }
      } else if (companyAddress.trim() === IUH_DEFAULT_ADDRESS) {
        setCompanyAddress('');
      }
    }
  };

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

    if (selectedLocationIds.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 01 vị trí mặt bằng dự kiến đặt sự kiện.');
      return;
    }

    if (computedTimeSlots.length === 0) {
      setErrorMsg('Vui lòng chọn ngày tổ chức sự kiện hợp lệ.');
      return;
    }

    if (isOverMaxRangeDays) {
      setErrorMsg('Một hồ sơ chỉ đăng ký tối đa 45 ngày. Vui lòng rút ngắn khoảng ngày hoặc tách thành nhiều đợt.');
      return;
    }

    const activeIds = selectedLocationIds.filter(
      (id) => !(portalConfig.eventPortal.disabledLocationIds || []).includes(id)
    );
    if (activeIds.length !== selectedLocationIds.length) {
      setSelectedLocationIds(activeIds);
      setErrorMsg('Một số vị trí đã chọn hiện đang tạm ngưng tiếp nhận. Vui lòng chọn lại vị trí đang mở.');
      return;
    }

    if (todayIso && computedTimeSlots.some((s) => s.date < todayIso)) {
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

    if (isUnderTenWorkingDays && portalConfig.eventPortal.tenDayRuleMode === 'strict') {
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

    const normalizedDrive = sanitizePublicHttpUrl(scanDriveUrl);
    if (!normalizedDrive) {
      setErrorMsg(
        'Vui lòng dán đường link Google Drive công khai hợp lệ (https://...) chứa bộ hồ sơ bản scan.'
      );
      return;
    }

    if (!agreedRules) {
      setErrorMsg('Vui lòng xác nhận cam kết tuân thủ quy định tổ chức sự kiện của Trường.');
      return;
    }

    if (captchaRef.current && !captchaRef.current.validate()) {
      setErrorMsg('Vui lòng hoàn tất xác thực bảo mật chống gửi tự động.');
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
      captchaRef.current?.refresh();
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

      const turnstileToken = captchaRef.current?.getToken() || '';
      await verifyTurnstileBeforeSubmit(turnstileToken, 'event_booking');

      const sanitizedDrive = sanitizePublicHttpUrl(scanDriveUrl);

      const formattedOrganizerName = isLecturerOrganizer
        ? `GV. ${contactName.trim()} (${companyName.trim()})`
        : companyName.trim();

      const res = await createEventRegistration({
        companyName: formattedOrganizerName,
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
        representativeCccd: '',
        representativePermanentAddress: '',
        supervisorName: contactName.trim(),
        supervisorCccd: '',
        supervisorPhone: contactPhone.trim(),
        programContent: programContent.trim(),
        areaSize: SETUP_FORMAT_LABELS[setupFormat],
        staffCount: 1,
        staffMale: 0,
        staffFemale: 0,
        needsConstructionOrPower: needsConstructionOrPower || isBoothOrBackdrop,
        hasSamplingFood: samplingFood || samplingCosmetics,
        samplingCosmetics,
        samplingFood,
        scanDeliveryMethod: 'drive',
        scanDriveUrl: sanitizedDrive,
        hasCommunicationPlan,
        communicationDetails: communicationDetails.trim(),
        samplingDetails: samplingDetails.trim(),
        notes: notes.trim(),
        staffList: [],
        equipmentList: [],
        source: 'portal',
      });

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
      captchaRef.current?.refresh();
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
                {scanDriveUrl.trim() && (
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
                )}
              </div>

              <p style={{ fontSize: 13, color: '#334155' }}>
                Hồ sơ đã được ghi nhận trực tiếp trên hệ thống tiếp nhận sự kiện ICC. Vui lòng lưu SĐT hoặc mã hồ sơ bên trên để tra cứu tiến độ.
              </p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
                <Link
                  href={`/su-kien/?ref=${encodeURIComponent(submittedRef)}`}
                  className="ev-btn ev-btn-primary"
                >
                  Theo dõi tiến độ hồ sơ ngay
                </Link>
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
                <div className={`ev-alert ${portalConfig.eventPortal.tenDayRuleMode === 'strict' ? 'ev-alert-danger' : 'ev-alert-warn'}`}>
                  <strong>Lưu ý thời hạn nộp hồ sơ:</strong> Hồ sơ sự kiện sân trường cần gửi trước tối thiểu <strong>{minWorkingDays} ngày làm việc</strong> (hiện còn <strong>{workingDaysLead}</strong> ngày làm việc).
                  {portalConfig.eventPortal.tenDayRuleMode !== 'strict' &&
                    ' Phiếu sẽ được gắn cờ xử lý gấp để ICC xem xét ưu tiên hoặc xin chủ trương đặc biệt.'}
                </div>
              )}

              {/* PHẦN 1 */}
              <RevealSection delayMs={20}>
              <section className="ev-section-card">
                <h2 className="ev-section-title">1. Thông tin Đơn vị / Cá nhân đề nghị</h2>
                <div className="ev-grid-2">
                  <div className="ev-field">
                    <label htmlFor="ev-organizer-type" className="ev-label">
                      Phân loại đối tượng đăng ký <span className="ev-req">*</span>
                    </label>
                    <select
                      id="ev-organizer-type"
                      className="ev-select"
                      value={
                        organizerType === 'school_event' ? 'internal_unit' : organizerType
                      }
                      onChange={(e) => handleOrganizerTypeChange(e.target.value as EventOrganizerType)}
                    >
                      <option value="business">Doanh nghiệp / Đối tác bên ngoài</option>
                      <option value="internal_unit">Khoa / Viện / Phòng / Trung tâm IUH</option>
                      <option value="individual_lecturer">Cá nhân là Giảng viên / Viên chức IUH</option>
                    </select>
                  </div>

                  <div className="ev-field">
                    <label htmlFor="ev-company-name" className="ev-label">
                      {isLecturerOrganizer
                        ? 'Đơn vị công tác (Khoa / Viện / Phòng)'
                        : isInternalOrganizer
                        ? 'Khoa / Viện / Trung tâm IUH'
                        : 'Tên Công ty / Đối tác thực hiện'}{' '}
                      <span className="ev-req">*</span>
                    </label>
                    {isInternalOrganizer ? (
                      <IuhUnitSelect
                        key={organizerType}
                        id="ev-company-name"
                        value={companyName}
                        placeholder="-- Chọn Khoa / Viện / Trung tâm IUH --"
                        customPlaceholder={
                          isLecturerOrganizer
                            ? 'Nhập tên Bộ môn / Đơn vị công tác...'
                            : 'Nhập tên đơn vị phối hợp khác...'
                        }
                        onChangeUnit={(name) => setCompanyName(name)}
                        required
                      />
                    ) : (
                      <input
                        id="ev-company-name"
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
                    <label className="ev-label">
                      {isInternalOrganizer ? 'Địa chỉ / Cơ sở IUH' : 'Địa chỉ trụ sở đơn vị'}{' '}
                      <span className="ev-req">*</span>
                    </label>
                    <input
                      type="text"
                      className="ev-input"
                      required
                      placeholder={
                        isInternalOrganizer
                          ? IUH_DEFAULT_ADDRESS
                          : 'Số nhà, đường, quận/huyện, tỉnh/thành'
                      }
                      value={companyAddress}
                      onChange={(e) => setCompanyAddress(e.target.value)}
                    />
                  </div>
                  <div className="ev-field">
                    <label className="ev-label">
                      {isLecturerOrganizer
                        ? 'Họ tên Giảng viên / Viên chức'
                        : 'Họ tên người liên hệ / Đại diện'}{' '}
                      <span className="ev-req">*</span>
                    </label>
                    <input
                      type="text"
                      className="ev-input"
                      required
                      placeholder={
                        isLecturerOrganizer ? 'VD: ThS. Nguyễn Văn A' : undefined
                      }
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
                      placeholder={
                        isInternalOrganizer ? 'VD: hovaten@iuh.edu.vn' : 'VD: sukien@congty.vn'
                      }
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                    />
                    <span style={{ fontSize: 11.5, color: '#64748b' }}>
                      Nhận thông báo kết quả phê duyệt hồ sơ từ ICC (khuyến nghị điền).
                    </span>
                  </div>
                </div>
              </section>
              </RevealSection>

              {/* PHẦN 2 */}
              <RevealSection delayMs={60}>
              <section className="ev-section-card">
                <h2 className="ev-section-title">2. Chọn Vị trí Mặt bằng &amp; Thời gian Tổ chức</h2>

                <div style={{ marginBottom: 14 }}>
                  <div className="ev-label" style={{ marginBottom: 8 }}>
                    Chọn ít nhất 01 vị trí mặt bằng <span className="ev-req">*</span>
                  </div>

                  <div className="ev-space-tabs" role="tablist" aria-label="Phân khu vị trí mặt bằng">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeSpaceTab === 'ban_booth'}
                      className={`ev-space-tab is-ban-booth${activeSpaceTab === 'ban_booth' ? ' is-active' : ''}`}
                      onClick={() => setActiveSpaceTab('ban_booth')}
                    >
                      <span>Khu vực Đặt Bàn / Booth ({banBoothLocations.length})</span>
                      {banBoothSelectedCount > 0 && (
                        <span className="ev-space-tab-pill">{banBoothSelectedCount} đã chọn</span>
                      )}
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeSpaceTab === 'backdrop'}
                      className={`ev-space-tab is-backdrop${activeSpaceTab === 'backdrop' ? ' is-active' : ''}`}
                      onClick={() => setActiveSpaceTab('backdrop')}
                    >
                      <span>Khu vực Đặt Backdrop ({backdropLocations.length})</span>
                      {backdropSelectedCount > 0 && (
                        <span className="ev-space-tab-pill">{backdropSelectedCount} đã chọn</span>
                      )}
                    </button>
                  </div>

                  <div className={`ev-space-panel${activeSpaceTab === 'backdrop' ? ' is-backdrop' : ''}`}>
                    <div className="ev-loc-grid">
                      {(activeSpaceTab === 'ban_booth' ? banBoothLocations : backdropLocations).map((loc) => {
                        const checked = selectedLocationIds.includes(loc.id);
                        const hasConflict = conflictedLocationIds.has(loc.id);
                        const displayTitle = loc.id === 'nvd' ? 'NVD' : loc.name;
                        const isBackdrop = activeSpaceTab === 'backdrop';
                        return (
                          <label
                            key={loc.id}
                            className={`ev-loc-item${isBackdrop ? ' is-backdrop' : ''} ${checked ? 'selected' : ''} ${hasConflict ? 'has-conflict' : ''}`}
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
                  </div>
                </div>

                <div className="ev-grid-3" style={{ marginBottom: 12 }}>
                  <div className="ev-field">
                    <label className="ev-label">
                      Từ ngày <span className="ev-req">*</span>
                    </label>
                    <input
                      type="date"
                      min={todayIso || undefined}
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
                      min={rangeStartDate || todayIso || undefined}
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
                      Link Google Drive công khai chứa bộ hồ sơ bản scan <span className="ev-req">*</span>
                    </label>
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
                  </div>
                </div>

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
                  <TurnstileWidget ref={captchaRef} action="event_booking" />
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
                    Nộp bộ hồ sơ bản scan qua <strong>Link Google Drive công khai</strong>.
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
              <p>
                <strong>{isLecturerOrganizer ? 'Giảng viên / Đơn vị:' : 'Đơn vị đề nghị:'}</strong>{' '}
                {isLecturerOrganizer
                  ? `GV. ${contactName.trim()} (${companyName.trim()})`
                  : companyName}
              </p>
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
                Qua Drive công khai ({sanitizePublicHttpUrl(scanDriveUrl)})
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
