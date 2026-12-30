import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getOffsetIsoDate, sanitizePublicHttpUrl } from './event-booking-constants';
import { getFirebaseDb } from './firebase';
import {
  LED_BOOKINGS_COLLECTION,
  LED_SLOTS_COLLECTION,
  doLedTimesOverlap,
  generateLedRefCode,
  type LedBookingStatus,
  type LedUnitType,
} from './led-booking-constants';

export interface LedPublicSlotRecord {
  id: string;
  refCode: string;
  unitName: string;
  unitType: LedUnitType;
  programTitle: string;
  date: string; // YYYY-MM-DD
  timeStart: string; // HH:mm
  timeEnd: string; // HH:mm
  status: LedBookingStatus;
  createdAt: string;
  updatedAt: string;
}

export interface LedBookingRecord extends LedPublicSlotRecord {
  requesterName: string;
  requesterPhone: string;
  requesterEmail: string;
  driveFileUrl: string;
  fileSpecNote?: string;
  notes?: string;
  adminNote?: string;
  source: 'portal' | 'admin';
}

export interface CreateLedBookingInput {
  unitName: string;
  unitType: LedUnitType;
  programTitle: string;
  date: string;
  timeStart: string;
  timeEnd: string;
  requesterName: string;
  requesterPhone: string;
  requesterEmail: string;
  driveFileUrl: string;
  fileSpecNote?: string;
  notes?: string;
  source?: 'portal' | 'admin';
  initialStatus?: LedBookingStatus;
}

const RATE_LIMIT_KEY = 'icc_led_last_submit_at';

export interface LedSlotQueryOptions {
  minDate?: string;
  maxItems?: number;
}

const LED_SLOTS_CACHE_TTL_MS = 90_000;
let ledSlotsCache: { key: string; fetchedAt: number; items: LedPublicSlotRecord[] } | null = null;

export async function fetchLedPublicSlots(
  options?: LedSlotQueryOptions
): Promise<LedPublicSlotRecord[]> {
  const minDate = options?.minDate ?? getOffsetIsoDate(-30);
  const maxItems = options?.maxItems ?? 150;
  const cacheKey = `${minDate}_${maxItems}`;
  if (ledSlotsCache && ledSlotsCache.key === cacheKey && Date.now() - ledSlotsCache.fetchedAt < LED_SLOTS_CACHE_TTL_MS) {
    return ledSlotsCache.items;
  }
  const db = getFirebaseDb();
  const q = query(
    collection(db, LED_SLOTS_COLLECTION),
    where('date', '>=', minDate),
    orderBy('date', 'asc'),
    limit(maxItems)
  );
  const snap = await getDocs(q);
  const items = snap.docs
    .map((d) => ({ ...(d.data() as LedPublicSlotRecord), id: d.id }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.timeStart.localeCompare(b.timeStart));
  ledSlotsCache = { key: cacheKey, fetchedAt: Date.now(), items };
  return items;
}

export function subscribeLedPublicSlots(
  onUpdate: (items: LedPublicSlotRecord[]) => void,
  onError?: (err: Error) => void,
  options?: LedSlotQueryOptions
): Unsubscribe {
  const db = getFirebaseDb();
  const minDate = options?.minDate ?? getOffsetIsoDate(-30);
  const maxItems = options?.maxItems ?? 150;
  const q = query(
    collection(db, LED_SLOTS_COLLECTION),
    where('date', '>=', minDate),
    orderBy('date', 'asc'),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as LedPublicSlotRecord), id: d.id }))
        .sort((a, b) => a.date.localeCompare(b.date) || a.timeStart.localeCompare(b.timeStart));
      onUpdate(items);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeLedBookingsAdmin(
  onUpdate: (items: LedBookingRecord[]) => void,
  onError?: (err: Error) => void,
  options?: { maxItems?: number }
): Unsubscribe {
  const db = getFirebaseDb();
  const maxItems = options?.maxItems ?? 350;
  const q = query(
    collection(db, LED_BOOKINGS_COLLECTION),
    orderBy('createdAt', 'desc'),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as LedBookingRecord), id: d.id }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onUpdate(items);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function findLedSlotConflicts(
  date: string,
  timeStart: string,
  timeEnd: string,
  ignoreId?: string
): Promise<LedPublicSlotRecord[]> {
  const db = getFirebaseDb();
  const q = query(collection(db, LED_SLOTS_COLLECTION), where('date', '==', date));
  const snap = await getDocs(q);
  const conflicts: LedPublicSlotRecord[] = [];
  for (const d of snap.docs) {
    if (ignoreId && d.id === ignoreId) continue;
    const slot = { ...(d.data() as LedPublicSlotRecord), id: d.id };
    if (slot.status === 'rejected' || slot.status === 'cancelled') continue;
    if (doLedTimesOverlap(timeStart, timeEnd, slot.timeStart, slot.timeEnd)) {
      conflicts.push(slot);
    }
  }
  return conflicts;
}

export async function createLedBooking(
  input: CreateLedBookingInput
): Promise<{ id: string; refCode: string }> {
  if (input.source !== 'admin' && typeof window !== 'undefined') {
    const prev = Number(localStorage.getItem(RATE_LIMIT_KEY) || '0');
    const diff = Date.now() - prev;
    if (diff >= 0 && diff < 30_000) {
      const waitSec = Math.ceil((30_000 - diff) / 1000);
      throw new Error(`Vui lòng đợi ${waitSec} giây trước khi gửi tiếp yêu cầu mới.`);
    }
  }

  const conflicts = await findLedSlotConflicts(input.date, input.timeStart, input.timeEnd);
  if (conflicts.length > 0) {
    const first = conflicts[0];
    throw new Error(
      `Khung giờ ${input.timeStart}–${input.timeEnd} ngày ${input.date} bị trùng với lịch của "${first.unitName}" (${first.timeStart}–${first.timeEnd}).`
    );
  }

  const db = getFirebaseDb();
  const docRef = doc(collection(db, LED_BOOKINGS_COLLECTION));
  const slotRef = doc(db, LED_SLOTS_COLLECTION, docRef.id);
  const nowIso = new Date().toISOString();
  const refCode = generateLedRefCode();
  const status: LedBookingStatus =
    input.source === 'admin' && input.initialStatus ? input.initialStatus : 'pending';
  const source: 'portal' | 'admin' = input.source || 'portal';

  const publicSlotPayload: Omit<LedPublicSlotRecord, 'id'> = {
    refCode,
    unitName: input.unitName.trim().slice(0, 200),
    unitType: input.unitType,
    programTitle: input.programTitle.trim().slice(0, 300),
    date: input.date,
    timeStart: input.timeStart,
    timeEnd: input.timeEnd,
    status,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const bookingPayload: Omit<LedBookingRecord, 'id'> = {
    ...publicSlotPayload,
    requesterName: input.requesterName.trim().slice(0, 120),
    requesterPhone: input.requesterPhone.trim().slice(0, 30),
    requesterEmail: input.requesterEmail.trim().slice(0, 160),
    driveFileUrl: sanitizePublicHttpUrl(input.driveFileUrl).slice(0, 500),
    fileSpecNote: (input.fileSpecNote || '').trim().slice(0, 300),
    notes: (input.notes || '').trim().slice(0, 500),
    adminNote: '',
    source,
  };

  const batch = writeBatch(db);
  batch.set(docRef, bookingPayload);
  batch.set(slotRef, { ...publicSlotPayload, source });
  await batch.commit();

  if (source !== 'admin' && typeof window !== 'undefined') {
    localStorage.setItem(RATE_LIMIT_KEY, String(Date.now()));
  }

  return { id: docRef.id, refCode };
}

export async function updateLedBookingStatus(
  id: string,
  status: LedBookingStatus,
  adminNote?: string
): Promise<void> {
  const db = getFirebaseDb();
  const nowIso = new Date().toISOString();
  const bookingRef = doc(db, LED_BOOKINGS_COLLECTION, id);
  const slotRef = doc(db, LED_SLOTS_COLLECTION, id);

  const batch = writeBatch(db);
  batch.update(bookingRef, {
    status,
    ...(adminNote !== undefined ? { adminNote: adminNote.trim() } : {}),
    updatedAt: nowIso,
  });
  batch.set(
    slotRef,
    {
      status,
      updatedAt: nowIso,
    },
    { merge: true }
  );
  await batch.commit();
}

export async function deleteLedBooking(id: string): Promise<void> {
  const db = getFirebaseDb();
  const batch = writeBatch(db);
  batch.delete(doc(db, LED_BOOKINGS_COLLECTION, id));
  batch.delete(doc(db, LED_SLOTS_COLLECTION, id));
  await batch.commit();
}
