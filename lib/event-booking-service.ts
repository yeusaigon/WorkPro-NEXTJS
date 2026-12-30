import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb } from './firebase';
import {
  ACTIVE_LOCKING_STATUSES,
  DEFAULT_CHECKLIST,
  EVENT_CONFIG_COLLECTION,
  EVENT_CONFIG_DOC_ID,
  EVENT_LOGS_COLLECTION,
  EVENT_REGISTRATIONS_COLLECTION,
  EVENT_SLOTS_COLLECTION,
  buildEventRefCode,
  buildPhoneLookupHashes,
  buildPhoneLookupToken,
  countWorkingDaysBetween,
  getLocationName,
  getLocationShortName,
  getOffsetIsoDate,
  getTodayIso,
  isPhoneLookupQuery,
  normalizePhoneDigits,
  sanitizePublicHttpUrl,
  timeToMinutes,
} from './event-booking-constants';
import type {
  EventActivityLog,
  EventBookingStatus,
  EventPublicSlotRecord,
  EventRegistrationRecord,
  EventTimeSlot,
  PostEventStatus,
  SlotConflict,
} from './event-booking-types';

export interface LegacySheetParsedItem {
  id: string;
  sheetRow: number;
  sheetTab: string;
  date: string;
  displayDate: string;
  locationId: string;
  spaceCategory: 'ban_booth' | 'backdrop';
  setupFormat: 'ban_12x20' | 'booth_3x3' | 'booth_lon' | 'backdrop' | 'ket_hop';
  companyName: string;
  rawCellValue: string;
  timeStart: string;
  timeEnd: string;
  isHolidayBlock: boolean;
  hasMergedConflictHint: boolean;
}

export const LEGACY_SHEET_ID = '1qSZTd3KQV15GWingFjGzOvB3vTKidWu0aw2wB54MdUY';
const MIGRATION_META_DOC = 'sheet_migration';
const RATE_LIMIT_KEY = 'icc_event_submit_timestamps_v1';

function cleanStr(val: unknown, maxLen = 500): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function normalizeTimeSlot(raw: Record<string, unknown>, fallbackDate: string): EventTimeSlot {
  const date = cleanStr(raw.date || fallbackDate, 10);
  const timeStart = cleanStr(raw.timeStart || '07:30', 5);
  const timeEnd = cleanStr(raw.timeEnd || '17:00', 5);
  const prepStart = cleanStr(raw.prepStart || timeStart, 5);
  const teardownEnd = cleanStr(raw.teardownEnd || timeEnd, 5);
  return { date, prepStart, timeStart, timeEnd, teardownEnd };
}

function normalizeSlotDoc(id: string, data: DocumentData): EventPublicSlotRecord {
  const date = cleanStr(data.date, 10);
  const timeStart = cleanStr(data.timeStart || '07:30', 5);
  const timeEnd = cleanStr(data.timeEnd || '17:00', 5);
  const prepStart = cleanStr(data.prepStart || timeStart, 5);
  const teardownEnd = cleanStr(data.teardownEnd || timeEnd, 5);
  const rawSlots = Array.isArray(data.timeSlots) ? data.timeSlots : [];
  const timeSlots: EventTimeSlot[] =
    rawSlots.length > 0
      ? rawSlots.map((s) => normalizeTimeSlot((s || {}) as Record<string, unknown>, date))
      : [{ date, prepStart, timeStart, timeEnd, teardownEnd }];

  return {
    id,
    refCode: cleanStr(data.refCode || id, 40),
    companyName: cleanStr(data.companyName, 200),
    eventTitle: cleanStr(data.eventTitle || data.companyName, 300),
    organizerType: (data.organizerType as EventPublicSlotRecord['organizerType']) || 'business',
    spaceCategory: data.spaceCategory === 'backdrop' ? 'backdrop' : 'ban_booth',
    setupFormat: (data.setupFormat as EventPublicSlotRecord['setupFormat']) || 'ban_12x20',
    locationIds: Array.isArray(data.locationIds)
      ? data.locationIds.map((x: unknown) => cleanStr(x, 60)).filter(Boolean)
      : [],
    date,
    timeStart,
    timeEnd,
    prepStart,
    teardownEnd,
    timeSlots,
    status: (data.status as EventBookingStatus) || 'pending',
    isHolidayBlock: Boolean(data.isHolidayBlock),
    isRushRequest: Boolean(data.isRushRequest),
    isBghOverride: Boolean(data.isBghOverride),
    needsConstructionOrPower: Boolean(data.needsConstructionOrPower),
    hasSamplingFood: Boolean(data.hasSamplingFood),
    needsThreePartySign: Boolean(data.needsThreePartySign),
    statusReason: data.statusReason ? cleanStr(data.statusReason, 400) : undefined,
    source: (data.source as EventPublicSlotRecord['source']) || 'portal',
    hasMergedConflictHint: Boolean(data.hasMergedConflictHint),
    rawCellValue: data.rawCellValue ? cleanStr(data.rawCellValue, 250) : undefined,
    lookupPhoneHashes: Array.isArray(data.lookupPhoneHashes)
      ? data.lookupPhoneHashes.map((h: unknown) => cleanStr(h, 40)).filter(Boolean)
      : undefined,
    createdAt: cleanStr(data.createdAt, 40),
    updatedAt: cleanStr(data.updatedAt, 40),
  };
}

function normalizeRegistrationDoc(id: string, data: DocumentData): EventRegistrationRecord {
  const base = normalizeSlotDoc(id, data);
  const rawChecklist = (data.complianceChecklist || {}) as Record<string, unknown>;
  return {
    ...base,
    companyAddress: cleanStr(data.companyAddress, 400),
    taxCode: cleanStr(data.taxCode, 40),
    contactName: cleanStr(data.contactName, 120),
    contactTitle: cleanStr(data.contactTitle, 120),
    contactPhone: cleanStr(data.contactPhone, 30),
    contactEmail: cleanStr(data.contactEmail, 160),
    representativeCccd: cleanStr(data.representativeCccd, 30),
    representativeCccdDate: cleanStr(data.representativeCccdDate, 20),
    representativeCccdPlace: cleanStr(data.representativeCccdPlace, 200),
    representativePermanentAddress: cleanStr(data.representativePermanentAddress, 300),
    representativeCurrentAddress: cleanStr(data.representativeCurrentAddress, 300),
    supervisorName: cleanStr(data.supervisorName || data.contactName, 120),
    supervisorCccd: cleanStr(data.supervisorCccd || data.representativeCccd, 30),
    supervisorPhone: cleanStr(data.supervisorPhone || data.contactPhone, 30),
    programContent: cleanStr(data.programContent, 2000),
    areaSize: cleanStr(data.areaSize, 120),
    staffCount: Number(data.staffCount) || 0,
    staffMale: Number(data.staffMale) || 0,
    staffFemale: Number(data.staffFemale) || 0,
    hasCommunicationPlan: Boolean(data.hasCommunicationPlan),
    communicationDetails: cleanStr(data.communicationDetails, 600),
    samplingDetails: cleanStr(data.samplingDetails, 600),
    samplingCosmetics: Boolean(data.samplingCosmetics),
    samplingFood: Boolean(data.samplingFood),
    scanDeliveryMethod: data.scanDeliveryMethod === 'email' ? 'email' : data.scanDeliveryMethod === 'drive' ? 'drive' : undefined,
    scanDriveUrl: sanitizePublicHttpUrl(cleanStr(data.scanDriveUrl, 500)),
    equipmentDetailsSummary: cleanStr(data.equipmentDetailsSummary, 600),
    notes: cleanStr(data.notes, 1000),
    staffList: Array.isArray(data.staffList) ? data.staffList : [],
    equipmentList: Array.isArray(data.equipmentList) ? data.equipmentList : [],
    complianceChecklist: {
      thuNgo: Boolean(rawChecklist.thuNgo),
      camKetAnToan: Boolean(rawChecklist.camKetAnToan),
      danhSachNhanSu: Boolean(rawChecklist.danhSachNhanSu),
      yKienPhongDichVu: Boolean(rawChecklist.yKienPhongDichVu),
      yKienPhongQuanTri: Boolean(rawChecklist.yKienPhongQuanTri),
      yKienPhongKtx: Boolean(rawChecklist.yKienPhongKtx),
      toTrinhBgh: Boolean(rawChecklist.toTrinhBgh),
      nghiemThuMatBang: Boolean(rawChecklist.nghiemThuMatBang),
    },
    assignedCoordinator: cleanStr(data.assignedCoordinator, 120),
    adminNote: cleanStr(data.adminNote, 1000),
    postEventStatus: (data.postEventStatus as PostEventStatus) || 'pending',
    postEventNote: cleanStr(data.postEventNote, 600),
    reviewedBy: cleanStr(data.reviewedBy, 120),
    reviewedAt: cleanStr(data.reviewedAt, 40),
    syncedToSchedule: Boolean(data.syncedToSchedule),
  };
}

function getEffectiveRangeMinutes(slot: Pick<EventTimeSlot, 'prepStart' | 'timeStart' | 'timeEnd' | 'teardownEnd'>) {
  const s = timeToMinutes(slot.prepStart || slot.timeStart || '07:30');
  const e = timeToMinutes(slot.teardownEnd || slot.timeEnd || '17:00');
  return {
    start: s > 0 ? s : 7 * 60,
    end: e > s ? e : 17 * 60 + 30,
  };
}

/**
 * Kiểm tra trùng lịch chặt chẽ: khóa đối với toàn bộ hồ sơ pending / coordinating / submitted_bgh / approved hoặc ngày nghỉ lễ.
 */
export function detectConflictsAgainstList(
  existingSlots: EventPublicSlotRecord[],
  targetLocationIds: string[],
  requestedSlots: EventTimeSlot[],
  ignoreDocId?: string
): SlotConflict[] {
  const wantedLocs = new Set(targetLocationIds.filter(Boolean));
  if (wantedLocs.size === 0 || requestedSlots.length === 0) return [];

  const conflicts: SlotConflict[] = [];
  const seenKeys = new Set<string>();

  for (const record of existingSlots) {
    if (ignoreDocId && record.id === ignoreDocId) continue;
    const isBlocking = record.isHolidayBlock || ACTIVE_LOCKING_STATUSES.includes(record.status);
    if (!isBlocking) continue;

    const existingSessions =
      record.timeSlots && record.timeSlots.length > 0
        ? record.timeSlots
        : [
            {
              date: record.date,
              prepStart: record.prepStart || record.timeStart,
              timeStart: record.timeStart,
              timeEnd: record.timeEnd,
              teardownEnd: record.teardownEnd || record.timeEnd,
            },
          ];

    for (const reqSlot of requestedSlots) {
      const reqRange = getEffectiveRangeMinutes(reqSlot);
      const matchedSession = existingSessions.find((ex) => {
        if (ex.date !== reqSlot.date) return false;
        if (record.isHolidayBlock) return true;
        const exRange = getEffectiveRangeMinutes(ex);
        return reqRange.start < exRange.end && reqRange.end > exRange.start;
      });
      if (!matchedSession) continue;

      for (const locId of record.locationIds) {
        if (!record.isHolidayBlock && !wantedLocs.has(locId)) continue;
        const targetLoc = record.isHolidayBlock ? Array.from(wantedLocs)[0] : locId;
        const key = `${record.id}_${reqSlot.date}_${targetLoc}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        conflicts.push({
          locationId: targetLoc,
          locationName: getLocationName(targetLoc),
          date: reqSlot.date,
          timeStart: matchedSession.prepStart || matchedSession.timeStart,
          timeEnd: matchedSession.teardownEnd || matchedSession.timeEnd,
          companyName: record.companyName,
          eventTitle: record.eventTitle,
          refCode: record.refCode,
          status: record.status,
          isHolidayBlock: record.isHolidayBlock,
        });
      }
    }
  }

  return conflicts;
}

export interface PublicSlotQueryOptions {
  minDate?: string;
  maxItems?: number;
}

export async function fetchPublicEventSlots(
  options?: PublicSlotQueryOptions
): Promise<EventPublicSlotRecord[]> {
  const db = getFirebaseDb();
  const minDate = options?.minDate ?? getOffsetIsoDate(-30);
  const maxItems = options?.maxItems ?? 150;
  const snap = await getDocs(
    query(
      collection(db, EVENT_SLOTS_COLLECTION),
      where('date', '>=', minDate),
      orderBy('date', 'asc'),
      limit(maxItems)
    )
  );
  return snap.docs
    .map((d) => normalizeSlotDoc(d.id, d.data()))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function subscribePublicEventSlots(
  onData: (items: EventPublicSlotRecord[]) => void,
  onError?: (err: Error) => void,
  options?: PublicSlotQueryOptions
): () => void {
  const db = getFirebaseDb();
  const minDate = options?.minDate ?? getOffsetIsoDate(-30);
  const maxItems = options?.maxItems ?? 150;
  const q = query(
    collection(db, EVENT_SLOTS_COLLECTION),
    where('date', '>=', minDate),
    orderBy('date', 'asc'),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      const sorted = snap.docs
        .map((d) => normalizeSlotDoc(d.id, d.data()))
        .sort((a, b) => a.date.localeCompare(b.date));
      onData(sorted);
    },
    (err) => {
      onError?.(err);
    }
  );
}

function mapLegacySnapshotToSlots(snapshot: {
  exportedAt: string;
  items: LegacySheetParsedItem[];
}): EventPublicSlotRecord[] {
  return snapshot.items.map((item) => ({
    id: item.id,
    refCode: `GS-${item.date.replace(/-/g, '')}-${item.sheetRow}`,
    companyName: item.companyName,
    eventTitle: item.companyName,
    organizerType: item.companyName.toLowerCase().includes('khoa') ? 'internal_unit' : 'business',
    spaceCategory: item.spaceCategory,
    setupFormat: item.setupFormat,
    locationIds: [item.locationId],
    date: item.date,
    timeStart: item.timeStart,
    timeEnd: item.timeEnd,
    prepStart: item.timeStart,
    teardownEnd: item.timeEnd,
    timeSlots: [
      {
        date: item.date,
        prepStart: item.timeStart,
        timeStart: item.timeStart,
        timeEnd: item.timeEnd,
        teardownEnd: item.timeEnd,
      },
    ],
    status: 'approved',
    isHolidayBlock: item.isHolidayBlock,
    source: 'sheet_import',
    hasMergedConflictHint: item.hasMergedConflictHint,
    rawCellValue: item.rawCellValue,
    createdAt: snapshot.exportedAt,
    updatedAt: snapshot.exportedAt,
  }));
}

async function mergeWithLegacyFallbackIfNeeded(
  firestoreItems: EventPublicSlotRecord[]
): Promise<EventPublicSlotRecord[]> {
  if (firestoreItems.some((s) => s.source === 'sheet_import')) {
    return firestoreItems;
  }
  try {
    const migration = await getSheetMigrationStatus().catch(() => null);
    if (migration?.migratedAt) return firestoreItems;
    const snapshot = await fetchLegacySheetSnapshot();
    const legacy = mapLegacySnapshotToSlots(snapshot);
    const ids = new Set(firestoreItems.map((x) => x.id));
    return [...firestoreItems, ...legacy.filter((x) => !ids.has(x.id))];
  } catch {
    return firestoreItems;
  }
}

export async function fetchPublicEventSlotsWithFallback(
  options?: PublicSlotQueryOptions
): Promise<{ items: EventPublicSlotRecord[]; notice: string | null }> {
  try {
    const items = await fetchPublicEventSlots(options);
    const merged = await mergeWithLegacyFallbackIfNeeded(items);
    return { items: merged, notice: null };
  } catch {
    const merged = await mergeWithLegacyFallbackIfNeeded([]);
    return { items: merged, notice: 'Đang hiển thị dữ liệu đồng bộ mặt bằng trực tuyến.' };
  }
}

export function subscribePublicEventSlotsWithFallback(
  onData: (items: EventPublicSlotRecord[], notice: string | null) => void,
  options?: PublicSlotQueryOptions
): () => void {
  let active = true;
  const unsub = subscribePublicEventSlots(
    async (items) => {
      if (!active) return;
      const merged = await mergeWithLegacyFallbackIfNeeded(items);
      if (!active) return;
      onData(merged, null);
    },
    async () => {
      if (!active) return;
      const merged = await mergeWithLegacyFallbackIfNeeded([]);
      if (!active) return;
      onData(merged, 'Đang hiển thị dữ liệu đồng bộ mặt bằng trực tuyến.');
    },
    options
  );
  return () => {
    active = false;
    unsub();
  };
}

export function subscribeAdminRegistrations(
  onData: (items: EventRegistrationRecord[]) => void,
  onError?: (err: Error) => void,
  options?: { maxItems?: number }
): () => void {
  const db = getFirebaseDb();
  const maxItems = options?.maxItems ?? 350;
  const q = query(
    collection(db, EVENT_REGISTRATIONS_COLLECTION),
    orderBy('createdAt', 'desc'),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => normalizeRegistrationDoc(d.id, d.data())));
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function checkClientSubmitRateLimit(maxPerHour = 6): { allowed: boolean; reason?: string } {
  if (typeof window === 'undefined') return { allowed: true };
  try {
    const raw = localStorage.getItem(RATE_LIMIT_KEY);
    const list: number[] = raw ? JSON.parse(raw) : [];
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    const recent = list.filter((ts) => typeof ts === 'number' && ts > oneHourAgo);
    if (recent.length >= maxPerHour) {
      return {
        allowed: false,
        reason: `Thiết bị này đã gửi tối đa ${maxPerHour} hồ sơ trong 1 giờ qua. Vui lòng thử lại sau ít phút hoặc liên hệ Trung tâm TT-TT.`,
      };
    }
    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}

function recordClientSubmitTimestamp() {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(RATE_LIMIT_KEY);
    const list: number[] = raw ? JSON.parse(raw) : [];
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    const next = [Date.now(), ...list.filter((ts) => typeof ts === 'number' && ts > oneHourAgo)].slice(
      0,
      20
    );
    localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export async function findLiveConflictsForSlots(
  locationIds: string[],
  requestedSlots: EventTimeSlot[],
  ignoreDocId?: string
): Promise<{ conflicts: SlotConflict[]; checkFailed: boolean }> {
  const dates = Array.from(new Set(requestedSlots.map((s) => s.date).filter(Boolean)));
  if (dates.length === 0 || locationIds.length === 0) {
    return { conflicts: [], checkFailed: false };
  }

  let existing: EventPublicSlotRecord[] = [];
  let firestoreFailed = false;
  try {
    const db = getFirebaseDb();
    // Đọc toàn bộ slots active đang giữ chỗ để không bỏ sót phiếu nhiều ngày có `date` khởi đầu ở quá khứ
    const q = query(
      collection(db, EVENT_SLOTS_COLLECTION),
      where('status', 'in', ACTIVE_LOCKING_STATUSES)
    );
    const snap = await getDocs(q);
    existing = snap.docs.map((d) => normalizeSlotDoc(d.id, d.data()));
  } catch (err) {
    console.error('[EventBooking] Không thể kiểm tra trùng lịch live:', err);
    firestoreFailed = true;
  }

  const merged = await mergeWithLegacyFallbackIfNeeded(existing);
  return {
    conflicts: detectConflictsAgainstList(merged, locationIds, requestedSlots, ignoreDocId),
    checkFailed: firestoreFailed && merged.length === 0,
  };
}

export interface CreatePublicRegistrationInput {
  companyName: string;
  companyAddress: string;
  taxCode?: string;
  eventTitle: string;
  organizerType: 'business' | 'internal_unit' | 'individual_lecturer' | 'school_event';
  spaceCategory: 'ban_booth' | 'backdrop';
  setupFormat: 'ban_12x20' | 'booth_3x3' | 'booth_lon' | 'backdrop' | 'ket_hop';
  locationIds: string[];
  timeSlots: EventTimeSlot[];
  contactName: string;
  contactTitle?: string;
  contactPhone: string;
  contactEmail: string;
  representativeCccd?: string;
  representativeCccdDate?: string;
  representativeCccdPlace?: string;
  representativePermanentAddress?: string;
  representativeCurrentAddress?: string;
  supervisorName: string;
  supervisorCccd: string;
  supervisorPhone: string;
  programContent: string;
  areaSize: string;
  staffCount: number;
  staffMale: number;
  staffFemale: number;
  needsConstructionOrPower: boolean;
  hasSamplingFood: boolean;
  samplingCosmetics?: boolean;
  samplingFood?: boolean;
  scanDeliveryMethod?: 'drive' | 'email';
  scanDriveUrl?: string;
  hasCommunicationPlan: boolean;
  communicationDetails?: string;
  samplingDetails?: string;
  equipmentDetailsSummary?: string;
  notes?: string;
  staffList: EventRegistrationRecord['staffList'];
  equipmentList: EventRegistrationRecord['equipmentList'];
  source?: 'portal' | 'admin';
  initialStatus?: EventBookingStatus;
  isHolidayBlock?: boolean;
  isBghOverride?: boolean;
  actorName?: string;
}

/** Kiểm tra một hồ sơ có khớp từ khóa tìm kiếm (tên đơn vị, sự kiện, vị trí, mã HS hoặc SĐT) không. */
export function matchesEventQuery(
  rec: EventPublicSlotRecord,
  rawQuery: string
): boolean {
  const trimmed = rawQuery.trim();
  if (!trimmed) return true;

  if (isPhoneLookupQuery(trimmed)) {
    const token = buildPhoneLookupToken(trimmed);
    if (token && rec.lookupPhoneHashes?.includes(token)) {
      return true;
    }
    const digits = normalizePhoneDigits(trimmed);
    const maybeReg = rec as Partial<EventRegistrationRecord>;
    if (
      (maybeReg.contactPhone && normalizePhoneDigits(maybeReg.contactPhone) === digits) ||
      (maybeReg.supervisorPhone && normalizePhoneDigits(maybeReg.supervisorPhone) === digits)
    ) {
      return true;
    }
  }

  const qLower = trimmed.toLowerCase();
  const compactQ = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const compactRef = rec.refCode.toUpperCase().replace(/[^A-Z0-9]/g, '');

  return (
    rec.companyName.toLowerCase().includes(qLower) ||
    rec.eventTitle.toLowerCase().includes(qLower) ||
    rec.refCode.toLowerCase().includes(qLower) ||
    (compactQ.length >= 4 && compactRef.includes(compactQ)) ||
    rec.locationIds.some(
      (id) =>
        getLocationName(id).toLowerCase().includes(qLower) ||
        getLocationShortName(id).toLowerCase().includes(qLower)
    )
  );
}

async function generateUniqueEventRefCode(): Promise<string> {
  for (let i = 0; i < 4; i += 1) {
    const candidate = buildEventRefCode();
    try {
      const existing = await lookupSlotByRefCode(candidate);
      if (!existing) return candidate;
    } catch {
      return candidate;
    }
  }
  return buildEventRefCode();
}

export async function createEventRegistration(
  input: CreatePublicRegistrationInput
): Promise<{ id: string; refCode: string; record: EventRegistrationRecord }> {
  const db = getFirebaseDb();

  const allowOverride = Boolean(input.isBghOverride && input.source === 'admin');
  if (!allowOverride) {
    // Kiểm tra trùng lịch tươi trước khi ghi batch
    const conflictRes = await findLiveConflictsForSlots(input.locationIds, input.timeSlots);
    if (conflictRes.checkFailed) {
      throw new Error('Không thể kết nối kiểm tra lịch mặt bằng lúc này. Vui lòng thử lại.');
    }
    if (conflictRes.conflicts.length > 0) {
      const first = conflictRes.conflicts[0];
      throw new Error(
        `Vị trí ${first.locationName} ngày ${first.date} (${first.timeStart} - ${first.timeEnd}) đã có đơn vị giữ chỗ (${first.companyName}). Vui lòng chọn vị trí hoặc ngày khác.`
      );
    }
  }

  const nowIso = new Date().toISOString();
  const sortedSlots = [...input.timeSlots].sort((a, b) => a.date.localeCompare(b.date));
  const firstSlot = sortedSlots[0];
  const workingDaysLead = countWorkingDaysBetween(getTodayIso(), firstSlot.date);
  const isHolidayBlock = Boolean(input.isHolidayBlock && input.source === 'admin');
  const isRushRequest =
    input.source === 'admin' || isHolidayBlock ? false : workingDaysLead < 10;

  const newRegRef = doc(collection(db, EVENT_REGISTRATIONS_COLLECTION));
  const id = newRegRef.id;
  const refCode = await generateUniqueEventRefCode();
  const status: EventBookingStatus = input.initialStatus || 'pending';
  const needsThreePartySign = Boolean(input.needsConstructionOrPower);
  const lookupPhoneHashes = buildPhoneLookupHashes([input.contactPhone, input.supervisorPhone]);

  const publicSlotPayload: Record<string, unknown> = {
    refCode,
    companyName: cleanStr(input.companyName, 200),
    eventTitle: cleanStr(input.eventTitle, 300),
    organizerType: input.organizerType,
    spaceCategory: input.spaceCategory,
    setupFormat: input.setupFormat,
    locationIds: input.locationIds,
    date: firstSlot.date,
    timeStart: firstSlot.timeStart,
    timeEnd: firstSlot.timeEnd,
    prepStart: firstSlot.prepStart || firstSlot.timeStart,
    teardownEnd: firstSlot.teardownEnd || firstSlot.timeEnd,
    timeSlots: sortedSlots,
    status,
    isHolidayBlock,
    isRushRequest,
    isBghOverride: Boolean(input.isBghOverride),
    needsConstructionOrPower: Boolean(input.needsConstructionOrPower),
    hasSamplingFood: Boolean(input.hasSamplingFood),
    needsThreePartySign,
    lookupPhoneHashes,
    source: input.source || 'portal',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const fullRegistrationPayload: Record<string, unknown> = {
    ...publicSlotPayload,
    companyAddress: cleanStr(input.companyAddress, 400),
    taxCode: cleanStr(input.taxCode, 40),
    contactName: cleanStr(input.contactName, 120),
    contactTitle: cleanStr(input.contactTitle, 120),
    contactPhone: cleanStr(input.contactPhone, 30),
    contactEmail: cleanStr(input.contactEmail, 160),
    representativeCccd: cleanStr(input.representativeCccd, 30),
    representativeCccdDate: cleanStr(input.representativeCccdDate, 20),
    representativeCccdPlace: cleanStr(input.representativeCccdPlace, 200),
    representativePermanentAddress: cleanStr(input.representativePermanentAddress, 300),
    representativeCurrentAddress: cleanStr(input.representativeCurrentAddress, 300),
    supervisorName: cleanStr(input.supervisorName || input.contactName, 120),
    supervisorCccd: cleanStr(input.supervisorCccd || input.representativeCccd, 30),
    supervisorPhone: cleanStr(input.supervisorPhone || input.contactPhone, 30),
    programContent: cleanStr(input.programContent, 2000),
    areaSize: cleanStr(input.areaSize, 120),
    staffCount: Number(input.staffCount) || input.staffList.length || 0,
    staffMale: Number(input.staffMale) || 0,
    staffFemale: Number(input.staffFemale) || 0,
    hasCommunicationPlan: Boolean(input.hasCommunicationPlan),
    communicationDetails: cleanStr(input.communicationDetails, 600),
    samplingDetails: cleanStr(input.samplingDetails, 600),
    samplingCosmetics: Boolean(input.samplingCosmetics),
    samplingFood: Boolean(input.samplingFood),
    scanDeliveryMethod: input.scanDeliveryMethod === 'email' ? 'email' : 'drive',
    scanDriveUrl: sanitizePublicHttpUrl(cleanStr(input.scanDriveUrl, 500)),
    equipmentDetailsSummary: cleanStr(input.equipmentDetailsSummary, 600),
    notes: cleanStr(input.notes, 1000),
    staffList: input.staffList.slice(0, 60),
    equipmentList: input.equipmentList.slice(0, 60),
    complianceChecklist: {
      ...DEFAULT_CHECKLIST,
      danhSachNhanSu: input.staffList.length > 0,
      camKetAnToan: false,
    },
    postEventStatus: 'pending',
    postEventNote: '',
  };

  const batch = writeBatch(db);
  batch.set(newRegRef, fullRegistrationPayload);
  batch.set(doc(db, EVENT_SLOTS_COLLECTION, id), publicSlotPayload);
  await batch.commit();

  if (input.source !== 'admin') {
    recordClientSubmitTimestamp();
  } else {
    try {
      await logEventActivity({
        action: 'CREATE_REGISTRATION',
        targetId: id,
        refCode,
        actorName: input.actorName || cleanStr(input.companyName, 120),
        details: `Tạo đăng ký sự kiện [${input.eventTitle}] tại ${input.locationIds
          .map(getLocationName)
          .join(', ')} (${sortedSlots.length} ngày)`,
        timestamp: nowIso,
      });
    } catch {
      // Bỏ qua lỗi ghi log nếu chưa đồng bộ auth
    }
  }

  return {
    id,
    refCode,
    record: normalizeRegistrationDoc(id, fullRegistrationPayload),
  };
}

export async function lookupSlotByRefCode(refCode: string): Promise<EventPublicSlotRecord | null> {
  const code = cleanStr(refCode, 40).toUpperCase();
  if (!code) return null;
  const db = getFirebaseDb();
  const q = query(collection(db, EVENT_SLOTS_COLLECTION), where('refCode', '==', code), limit(1));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const first = snap.docs[0];
  return normalizeSlotDoc(first.id, first.data());
}

/**
 * Tra cứu tất cả hồ sơ khớp Số điện thoại đã đăng ký qua token băm an toàn.
 * Nếu người đang thao tác là cán bộ ICC đã đăng nhập, kiểm tra bổ sung hồ sơ cũ chưa backfill hash.
 */
export async function lookupSlotsByPhone(rawPhone: string): Promise<EventPublicSlotRecord[]> {
  const token = buildPhoneLookupToken(rawPhone);
  const digits = normalizePhoneDigits(rawPhone);
  if (!token || !digits) return [];

  const db = getFirebaseDb();
  const map = new Map<string, EventPublicSlotRecord>();

  const q = query(
    collection(db, EVENT_SLOTS_COLLECTION),
    where('lookupPhoneHashes', 'array-contains', token),
    limit(20)
  );
  const snap = await getDocs(q);
  for (const d of snap.docs) {
    map.set(d.id, normalizeSlotDoc(d.id, d.data()));
  }

  // Fallback nội bộ cho chuyên viên ICC khi cần tra hồ sơ cũ trước thời điểm gắn lookupPhoneHashes
  const currentUser = getFirebaseAuth().currentUser;
  if (currentUser && !currentUser.isAnonymous && map.size === 0) {
    const regSnap = await getDocs(
      query(collection(db, EVENT_REGISTRATIONS_COLLECTION), limit(400))
    );
    for (const d of regSnap.docs) {
      const reg = normalizeRegistrationDoc(d.id, d.data());
      if (
        normalizePhoneDigits(reg.contactPhone) === digits ||
        normalizePhoneDigits(reg.supervisorPhone) === digits
      ) {
        map.set(reg.id, reg);
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * Đồng bộ ngầm lookupPhoneHashes cho các hồ sơ cũ khi chuyên viên ICC mở trang quản trị.
 */
export async function backfillMissingPhoneHashes(
  records: EventRegistrationRecord[]
): Promise<number> {
  const targets = records.filter((rec) => {
    if (rec.isHolidayBlock) return false;
    const expected = buildPhoneLookupHashes([rec.contactPhone, rec.supervisorPhone]);
    if (expected.length === 0) return false;
    const current = rec.lookupPhoneHashes || [];
    return expected.some((h) => !current.includes(h));
  });
  if (targets.length === 0) return 0;

  const db = getFirebaseDb();
  const chunk = targets.slice(0, 180);
  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();
  for (const rec of chunk) {
    const hashes = buildPhoneLookupHashes([rec.contactPhone, rec.supervisorPhone]);
    batch.set(
      doc(db, EVENT_SLOTS_COLLECTION, rec.id),
      { lookupPhoneHashes: hashes, updatedAt: nowIso },
      { merge: true }
    );
    batch.set(
      doc(db, EVENT_REGISTRATIONS_COLLECTION, rec.id),
      { lookupPhoneHashes: hashes, updatedAt: nowIso },
      { merge: true }
    );
  }
  await batch.commit();
  return chunk.length;
}

export async function updateEventBooking(
  id: string,
  updates: Partial<EventRegistrationRecord>,
  actorName: string,
  logDetail?: string
): Promise<void> {
  const db = getFirebaseDb();
  const nowIso = new Date().toISOString();
  const payload: Record<string, unknown> = {
    ...updates,
    updatedAt: nowIso,
  };
  delete payload.id;

  if (
    ('contactPhone' in updates || 'supervisorPhone' in updates) &&
    !('lookupPhoneHashes' in updates)
  ) {
    payload.lookupPhoneHashes = buildPhoneLookupHashes([
      updates.contactPhone,
      updates.supervisorPhone,
    ]);
  }

  const slotKeys: Array<keyof EventPublicSlotRecord> = [
    'refCode',
    'companyName',
    'eventTitle',
    'organizerType',
    'spaceCategory',
    'setupFormat',
    'locationIds',
    'date',
    'timeStart',
    'timeEnd',
    'prepStart',
    'teardownEnd',
    'timeSlots',
    'status',
    'isHolidayBlock',
    'isRushRequest',
    'isBghOverride',
    'needsConstructionOrPower',
    'hasSamplingFood',
    'needsThreePartySign',
    'statusReason',
    'lookupPhoneHashes',
    'source',
  ];

  const slotUpdates: Record<string, unknown> = { updatedAt: nowIso };
  for (const key of slotKeys) {
    if (key in payload) {
      slotUpdates[key] = payload[key];
    }
  }

  const batch = writeBatch(db);
  batch.set(doc(db, EVENT_REGISTRATIONS_COLLECTION, id), payload, { merge: true });
  batch.set(doc(db, EVENT_SLOTS_COLLECTION, id), slotUpdates, { merge: true });
  await batch.commit();

  await logEventActivity({
    action: updates.status ? 'UPDATE_STATUS' : 'UPDATE_BOOKING',
    targetId: id,
    refCode: updates.refCode,
    actorName,
    details: logDetail || `Cập nhật hồ sơ ${updates.refCode || id}`,
    timestamp: nowIso,
  });
}

export async function deleteEventBooking(id: string, actorName: string, label: string): Promise<void> {
  const db = getFirebaseDb();
  const batch = writeBatch(db);
  batch.delete(doc(db, EVENT_REGISTRATIONS_COLLECTION, id));
  batch.delete(doc(db, EVENT_SLOTS_COLLECTION, id));
  await batch.commit();

  await logEventActivity({
    action: 'DELETE_BOOKING',
    targetId: id,
    actorName,
    details: `Xóa hồ sơ sự kiện: ${label}`,
    timestamp: new Date().toISOString(),
  });
}

export async function logEventActivity(entry: EventActivityLog): Promise<void> {
  const db = getFirebaseDb();
  const logRef = doc(collection(db, EVENT_LOGS_COLLECTION));
  await setDoc(logRef, entry);
}

export async function fetchEventActivityLogs(maxItems = 60): Promise<EventActivityLog[]> {
  const db = getFirebaseDb();
  const q = query(
    collection(db, EVENT_LOGS_COLLECTION),
    orderBy('timestamp', 'desc'),
    limit(maxItems)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<EventActivityLog, 'id'>),
  }));
}

export async function fetchLegacySheetSnapshot(): Promise<{
  exportedAt: string;
  totalCount: number;
  items: LegacySheetParsedItem[];
}> {
  const res = await fetch('/data/legacy_event_sheet.json', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Không thể đọc dữ liệu snapshot Google Sheet cục bộ.');
  }
  return res.json();
}

export async function getSheetMigrationStatus(): Promise<{
  migratedAt?: string;
  importedCount?: number;
  migratedBy?: string;
} | null> {
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, EVENT_CONFIG_COLLECTION, MIGRATION_META_DOC));
  if (!snap.exists()) return null;
  return snap.data() as { migratedAt?: string; importedCount?: number; migratedBy?: string };
}

/**
 * Import idempotent toàn bộ lịch Google Sheet cũ (2025-2026) sang Firestore WorkPro.
 */
export async function importLegacySheetItemsToFirestore(
  items: LegacySheetParsedItem[],
  actorName: string
): Promise<{ importedCount: number; skippedExisting: number }> {
  const db = getFirebaseDb();
  const existingSnap = await getDocs(
    query(collection(db, EVENT_SLOTS_COLLECTION), where('source', '==', 'sheet_import'))
  );
  const existingIds = new Set(existingSnap.docs.map((d) => d.id));

  const toImport = items.filter((item) => !existingIds.has(item.id));
  const nowIso = new Date().toISOString();

  // Mỗi item ghi 2 doc (slots + registrations) -> tối đa 200 items/batch (400 ops < 500 limit)
  const CHUNK_SIZE = 180;
  for (let i = 0; i < toImport.length; i += CHUNK_SIZE) {
    const chunk = toImport.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const refCode = `GS-${item.date.replace(/-/g, '')}-${item.sheetRow}`;
      const slotDoc: Record<string, unknown> = {
        refCode,
        companyName: item.companyName,
        eventTitle: item.companyName,
        organizerType: item.companyName.toLowerCase().includes('khoa') ? 'internal_unit' : 'business',
        spaceCategory: item.spaceCategory,
        setupFormat: item.setupFormat,
        locationIds: [item.locationId],
        date: item.date,
        timeStart: item.timeStart,
        timeEnd: item.timeEnd,
        prepStart: item.timeStart,
        teardownEnd: item.timeEnd,
        timeSlots: [
          {
            date: item.date,
            prepStart: item.timeStart,
            timeStart: item.timeStart,
            timeEnd: item.timeEnd,
            teardownEnd: item.timeEnd,
          },
        ],
        status: item.isHolidayBlock ? 'approved' : 'approved',
        isHolidayBlock: item.isHolidayBlock,
        isRushRequest: false,
        isBghOverride: false,
        needsConstructionOrPower: item.setupFormat === 'booth_3x3' || item.setupFormat === 'booth_lon',
        hasSamplingFood: false,
        needsThreePartySign: false,
        source: 'sheet_import',
        hasMergedConflictHint: item.hasMergedConflictHint,
        rawCellValue: item.rawCellValue,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const regDoc: Record<string, unknown> = {
        ...slotDoc,
        companyAddress: 'Dữ liệu chuyển đổi từ Google Sheet ICC 2025-2026',
        taxCode: '',
        contactName: '',
        contactTitle: '',
        contactPhone: '',
        contactEmail: '',
        supervisorName: '',
        supervisorCccd: '',
        supervisorPhone: '',
        programContent: `Lịch sử Google Sheet (${item.sheetTab} - Dòng ${item.sheetRow}): ${item.rawCellValue}`,
        areaSize: item.setupFormat === 'booth_3x3' ? '3 x 3m' : 'Theo vị trí Google Sheet',
        staffCount: 0,
        staffMale: 0,
        staffFemale: 0,
        hasCommunicationPlan: false,
        staffList: [],
        equipmentList: [],
        complianceChecklist: {
          ...DEFAULT_CHECKLIST,
          toTrinhBgh: !item.isHolidayBlock,
        },
        adminNote: item.hasMergedConflictHint
          ? `Lưu ý: Ô gốc trên Google Sheet ghi gộp nhiều đơn vị ("${item.rawCellValue}"). Nên rà soát tách ca nếu cần.`
          : `Import tự động từ Google Sheet (${item.sheetTab}, dòng ${item.sheetRow}).`,
        postEventStatus: item.date < getTodayIso() ? 'good' : 'pending',
        postEventNote: '',
        reviewedBy: actorName,
        reviewedAt: nowIso,
      };

      batch.set(doc(db, EVENT_SLOTS_COLLECTION, item.id), slotDoc);
      batch.set(doc(db, EVENT_REGISTRATIONS_COLLECTION, item.id), regDoc);
    }
    await batch.commit();
  }

  await setDoc(
    doc(db, EVENT_CONFIG_COLLECTION, MIGRATION_META_DOC),
    {
      migratedAt: nowIso,
      importedCount: items.length,
      newlyAddedCount: toImport.length,
      migratedBy: actorName,
      sourceSheetId: LEGACY_SHEET_ID,
    },
    { merge: true }
  );

  await updateDoc(doc(db, EVENT_CONFIG_COLLECTION, EVENT_CONFIG_DOC_ID), {
    updatedAt: nowIso,
  }).catch(() => undefined);

  await logEventActivity({
    action: 'IMPORT_SHEET',
    targetId: LEGACY_SHEET_ID,
    actorName,
    details: `Import ${toImport.length} lịch mới (bỏ qua ${existingIds.size} lịch đã có) từ Google Sheet sang Firestore.`,
    timestamp: nowIso,
  });

  return {
    importedCount: toImport.length,
    skippedExisting: existingIds.size,
  };
}
