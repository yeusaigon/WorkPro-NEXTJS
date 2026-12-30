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
import {
  buildPhoneLookupHashes,
  buildPhoneLookupToken,
  getOffsetIsoDate,
  normalizePhoneDigits,
  sanitizePublicHttpUrl,
} from './event-booking-constants';
import { doLedTimesOverlap } from './led-booking-constants';
import { getFirebaseDb } from './firebase';
import {
  PHOTO_BOOKINGS_COLLECTION,
  PHOTO_SLOTS_COLLECTION,
  generatePhotoRefCode,
  type PhotoBookingStatus,
  type PhotoEventCategory,
  type PhotoUnitType,
} from './photo-booking-constants';
import { logEventActivity } from './event-booking-service';

export interface PhotoPublicSlotRecord {
  id: string;
  refCode: string;
  unitName: string;
  unitType: PhotoUnitType;
  eventTitle: string;
  eventCategory: PhotoEventCategory;
  date: string; // YYYY-MM-DD
  timeStart: string; // HH:mm
  timeEnd: string; // HH:mm
  location: string;
  status: PhotoBookingStatus;
  assignedPhotographer?: string;
  albumUrl?: string;
  statusReason?: string;
  lookupPhoneHashes?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PhotoBookingRecord extends PhotoPublicSlotRecord {
  requesterName: string;
  requesterPhone: string;
  requesterEmail: string;
  expectedGuests?: string;
  notes?: string;
  adminNote?: string;
  source: 'portal' | 'admin';
  syncedToSchedule?: boolean;
}

export interface CreatePhotoBookingInput {
  unitName: string;
  unitType: PhotoUnitType;
  eventTitle: string;
  eventCategory: PhotoEventCategory;
  date: string;
  timeStart: string;
  timeEnd: string;
  location: string;
  requesterName: string;
  requesterPhone: string;
  requesterEmail: string;
  expectedGuests?: string;
  notes?: string;
  source?: 'portal' | 'admin';
  initialStatus?: PhotoBookingStatus;
  assignedPhotographer?: string;
}

export interface PhotoSlotQueryOptions {
  minDate?: string;
  maxItems?: number;
}

const RATE_LIMIT_KEY = 'icc_photo_last_submit_at';

const PHOTO_SLOTS_CACHE_TTL_MS = 90_000;
let photoSlotsCache: { key: string; fetchedAt: number; items: PhotoPublicSlotRecord[] } | null = null;

export async function fetchPhotoPublicSlots(
  options?: PhotoSlotQueryOptions
): Promise<PhotoPublicSlotRecord[]> {
  const minDate = options?.minDate ?? getOffsetIsoDate(-30);
  const maxItems = options?.maxItems ?? 150;
  const cacheKey = `${minDate}_${maxItems}`;
  if (photoSlotsCache && photoSlotsCache.key === cacheKey && Date.now() - photoSlotsCache.fetchedAt < PHOTO_SLOTS_CACHE_TTL_MS) {
    return photoSlotsCache.items;
  }
  const db = getFirebaseDb();
  const q = query(
    collection(db, PHOTO_SLOTS_COLLECTION),
    where('date', '>=', minDate),
    orderBy('date', 'asc'),
    limit(maxItems)
  );
  const snap = await getDocs(q);
  const items = snap.docs
    .map((d) => ({ ...(d.data() as PhotoPublicSlotRecord), id: d.id }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.timeStart.localeCompare(b.timeStart));
  photoSlotsCache = { key: cacheKey, fetchedAt: Date.now(), items };
  return items;
}

export function subscribePhotoPublicSlots(
  onUpdate: (items: PhotoPublicSlotRecord[]) => void,
  onError?: (err: Error) => void,
  options?: PhotoSlotQueryOptions
): Unsubscribe {
  const db = getFirebaseDb();
  const minDate = options?.minDate ?? getOffsetIsoDate(-30);
  const maxItems = options?.maxItems ?? 150;
  const q = query(
    collection(db, PHOTO_SLOTS_COLLECTION),
    where('date', '>=', minDate),
    orderBy('date', 'asc'),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as PhotoPublicSlotRecord), id: d.id }))
        .sort((a, b) => a.date.localeCompare(b.date) || a.timeStart.localeCompare(b.timeStart));
      onUpdate(items);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribePhotoBookingsAdmin(
  onUpdate: (items: PhotoBookingRecord[]) => void,
  onError?: (err: Error) => void,
  options?: { maxItems?: number }
): Unsubscribe {
  const db = getFirebaseDb();
  const maxItems = options?.maxItems ?? 350;
  const q = query(
    collection(db, PHOTO_BOOKINGS_COLLECTION),
    orderBy('createdAt', 'desc'),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as PhotoBookingRecord), id: d.id }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onUpdate(items);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function detectPhotoTimeOverlaps(
  existing: PhotoPublicSlotRecord[],
  date: string,
  timeStart: string,
  timeEnd: string,
  ignoreId?: string
): PhotoPublicSlotRecord[] {
  if (!date || !timeStart || !timeEnd) return [];
  return existing.filter((slot) => {
    if (ignoreId && slot.id === ignoreId) return false;
    if (slot.date !== date) return false;
    if (slot.status === 'rejected' || slot.status === 'cancelled') return false;
    return doLedTimesOverlap(timeStart, timeEnd, slot.timeStart, slot.timeEnd);
  });
}

export async function createPhotoBooking(
  input: CreatePhotoBookingInput
): Promise<{ id: string; refCode: string }> {
  if (input.source !== 'admin' && typeof window !== 'undefined') {
    const prev = Number(localStorage.getItem(RATE_LIMIT_KEY) || '0');
    const diff = Date.now() - prev;
    if (diff >= 0 && diff < 30_000) {
      const waitSec = Math.ceil((30_000 - diff) / 1000);
      throw new Error(`Vui lòng đợi ${waitSec} giây trước khi gửi tiếp yêu cầu mới.`);
    }
  }

  const db = getFirebaseDb();
  const docRef = doc(collection(db, PHOTO_BOOKINGS_COLLECTION));
  const slotRef = doc(db, PHOTO_SLOTS_COLLECTION, docRef.id);
  const nowIso = new Date().toISOString();
  const refCode = generatePhotoRefCode();
  const source: 'portal' | 'admin' = input.source || 'portal';
  const status: PhotoBookingStatus =
    source === 'admin' && input.initialStatus ? input.initialStatus : 'pending';
  const lookupPhoneHashes = buildPhoneLookupHashes([input.requesterPhone]);

  const publicSlotPayload: Omit<PhotoPublicSlotRecord, 'id'> = {
    refCode,
    unitName: input.unitName.trim().slice(0, 200),
    unitType: input.unitType,
    eventTitle: input.eventTitle.trim().slice(0, 300),
    eventCategory: input.eventCategory,
    date: input.date,
    timeStart: input.timeStart,
    timeEnd: input.timeEnd,
    location: input.location.trim().slice(0, 200),
    status,
    assignedPhotographer: (input.assignedPhotographer || '').trim().slice(0, 120),
    albumUrl: '',
    statusReason: '',
    lookupPhoneHashes,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const bookingPayload: Omit<PhotoBookingRecord, 'id'> = {
    ...publicSlotPayload,
    requesterName: input.requesterName.trim().slice(0, 120),
    requesterPhone: input.requesterPhone.trim().slice(0, 30),
    requesterEmail: input.requesterEmail.trim().slice(0, 160),
    expectedGuests: (input.expectedGuests || '').trim().slice(0, 80),
    notes: (input.notes || '').trim().slice(0, 600),
    adminNote: '',
    source,
    syncedToSchedule: false,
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

export async function lookupPhotoSlotsByPhone(rawPhone: string): Promise<PhotoPublicSlotRecord[]> {
  const token = buildPhoneLookupToken(rawPhone);
  const digits = normalizePhoneDigits(rawPhone);
  if (!token || !digits) return [];

  const db = getFirebaseDb();
  const q = query(
    collection(db, PHOTO_SLOTS_COLLECTION),
    where('lookupPhoneHashes', 'array-contains', token),
    limit(20)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ ...(d.data() as PhotoPublicSlotRecord), id: d.id }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export async function lookupPhotoSlotByRefCode(rawCode: string): Promise<PhotoPublicSlotRecord | null> {
  const upper = rawCode.trim().toUpperCase();
  if (!upper) return null;
  const db = getFirebaseDb();
  const q = query(
    collection(db, PHOTO_SLOTS_COLLECTION),
    where('refCode', '==', upper),
    limit(5)
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { ...(d.data() as PhotoPublicSlotRecord), id: d.id };
}

export interface UpdatePhotoBookingPatch {
  refCode?: string;
  status?: PhotoBookingStatus;
  statusReason?: string;
  assignedPhotographer?: string;
  albumUrl?: string;
  adminNote?: string;
  syncedToSchedule?: boolean;
}

export async function updatePhotoBooking(
  id: string,
  patch: UpdatePhotoBookingPatch,
  actorName?: string,
  logDetail?: string
): Promise<void> {
  const db = getFirebaseDb();
  const nowIso = new Date().toISOString();
  const bookingRef = doc(db, PHOTO_BOOKINGS_COLLECTION, id);
  const slotRef = doc(db, PHOTO_SLOTS_COLLECTION, id);

  const safeAlbum =
    patch.albumUrl !== undefined ? sanitizePublicHttpUrl(patch.albumUrl).slice(0, 500) : undefined;

  const bookingUpdate: Record<string, unknown> = { updatedAt: nowIso };
  const slotUpdate: Record<string, unknown> = { updatedAt: nowIso };

  if (patch.status !== undefined) {
    bookingUpdate.status = patch.status;
    slotUpdate.status = patch.status;
  }
  if (patch.statusReason !== undefined) {
    const cleanReason = patch.statusReason.trim().slice(0, 300);
    bookingUpdate.statusReason = cleanReason;
    slotUpdate.statusReason = cleanReason;
  }
  if (patch.assignedPhotographer !== undefined) {
    const cleanCrew = patch.assignedPhotographer.trim().slice(0, 120);
    bookingUpdate.assignedPhotographer = cleanCrew;
    slotUpdate.assignedPhotographer = cleanCrew;
  }
  if (safeAlbum !== undefined) {
    bookingUpdate.albumUrl = safeAlbum;
    slotUpdate.albumUrl = safeAlbum;
  }
  if (patch.adminNote !== undefined) {
    bookingUpdate.adminNote = patch.adminNote.trim().slice(0, 500);
  }
  if (patch.syncedToSchedule !== undefined) {
    bookingUpdate.syncedToSchedule = patch.syncedToSchedule;
  }

  const batch = writeBatch(db);
  batch.update(bookingRef, bookingUpdate);
  if (Object.keys(slotUpdate).length > 1) {
    batch.set(slotRef, slotUpdate, { merge: true });
  }
  await batch.commit();

  if (actorName && logDetail) {
    logEventActivity({
      action: 'UPDATE_BOOKING',
      targetId: id,
      refCode: patch.refCode || id,
      actorName,
      details: `[Chụp hình] ${logDetail}`,
      timestamp: nowIso,
    }).catch(() => undefined);
  }
}

export async function deletePhotoBooking(
  id: string,
  actorName?: string,
  label?: string
): Promise<void> {
  const db = getFirebaseDb();
  const batch = writeBatch(db);
  batch.delete(doc(db, PHOTO_BOOKINGS_COLLECTION, id));
  batch.delete(doc(db, PHOTO_SLOTS_COLLECTION, id));
  await batch.commit();

  if (actorName) {
    logEventActivity({
      action: 'DELETE_BOOKING',
      targetId: id,
      refCode: label || id,
      actorName,
      details: `[Chụp hình] Xóa hồ sơ ${label || id}`,
      timestamp: new Date().toISOString(),
    }).catch(() => undefined);
  }
}
