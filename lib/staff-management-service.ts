import { deleteApp, initializeApp } from 'firebase/app';
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getFirebaseApp, getFirebaseAuth, getFirebaseDb } from './firebase';

export const STAFF_USERS_COLLECTION = 'icc_staff_users';
export const STAFF_DOMAIN = '@iuh.edu.vn';
export const LOCAL_FALLBACK_STAFF_KEY = 'icc_sa_staff_local_fallback_v1';

export type StaffRole = 'staff' | 'lead' | 'manager' | 'union_lead';
export type StaffStatus = 'active' | 'disabled';
export type StaffModuleScope =
  | 'business'
  | 'led'
  | 'schedule'
  | 'news'
  | 'union'
  | 'reports';

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  staff: 'Chuyên viên ICC',
  lead: 'Điều phối / Trưởng nhóm',
  manager: 'Nhà quản lý',
  union_lead: 'Tổ trưởng Công đoàn',
};

export const STAFF_MODULE_OPTIONS: ReadonlyArray<{
  id: StaffModuleScope;
  label: string;
}> = [
  { id: 'business', label: 'Sự kiện DN' },
  { id: 'led', label: 'Màn hình LED' },
  { id: 'schedule', label: 'Nhiếp ảnh' },
  { id: 'news', label: 'Tin tức & Web' },
  { id: 'union', label: 'Tổ Công đoàn' },
  { id: 'reports', label: 'Báo cáo tháng' },
];

export const DEFAULT_STAFF_MODULES: StaffModuleScope[] = [
  'business',
  'led',
  'schedule',
  'news',
  'reports',
];

export interface IccStaffRecord {
  email: string;
  uid: string;
  fullName: string;
  department: string;
  role: StaffRole;
  modules: StaffModuleScope[];
  status: StaffStatus;
  mustChangePassword: boolean;
  passwordChangedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  note?: string;
  pendingRulesSync?: boolean;
}

export interface ProvisionStaffInput {
  email: string;
  fullName: string;
  department: string;
  password: string;
  role: StaffRole;
  modules: StaffModuleScope[];
  mustChangePassword: boolean;
  note?: string;
  allowExternalDomain?: boolean;
}

export interface ProvisionStaffResult {
  record: IccStaffRecord;
  directorySynced: boolean;
  rulesBlocked: boolean;
}

export function normalizeStaffEmail(raw: string): string {
  const clean = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (!clean) return '';
  if (clean.includes('@')) return clean;
  return `${clean}${STAFF_DOMAIN}`;
}

export function isValidIuhStaffEmail(email: string, allowExternal = false): boolean {
  const clean = email.trim().toLowerCase();
  if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return false;
  if (allowExternal) return true;
  return /^[a-z0-9][a-z0-9._-]*@iuh\.edu\.vn$/.test(clean);
}

export function suggestEmailLocalFromName(fullName: string): string {
  const ascii = fullName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s._-]/g, ' ')
    .trim()
    .replace(/\s+/g, '');
  return ascii.slice(0, 48);
}

export function generateInitialPassword(length = 10): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%';
  const all = `${upper}${lower}${digits}${symbols}`;

  const pick = (pool: string): string => {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return pool[buf[0] % pool.length];
    }
    return pool[Math.floor(Math.random() * pool.length)];
  };

  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j =
      typeof crypto !== 'undefined' && crypto.getRandomValues
        ? crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1)
        : Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function evaluatePasswordStrength(pw: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
} {
  if (!pw) return { score: 0, label: 'Chưa nhập' };
  if (pw.length < 6) return { score: 1, label: 'Quá ngắn (cần tối thiểu 6 ký tự)' };
  let points = 1;
  if (pw.length >= 8) points += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) points += 1;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) points += 1;
  const labels: Record<number, string> = {
    1: 'Cơ bản (đạt mức tối thiểu)',
    2: 'Trung bình',
    3: 'Khá mạnh',
    4: 'Rất mạnh',
  };
  return {
    score: Math.min(4, points) as 0 | 1 | 2 | 3 | 4,
    label: labels[Math.min(4, points)],
  };
}

function isPermissionDeniedError(err: unknown): boolean {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = String((err as { code?: unknown }).code || '');
    return code === 'permission-denied' || code === 'firestore/permission-denied';
  }
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return msg.includes('missing or insufficient permissions') || msg.includes('permission-denied');
}

export function readLocalFallbackStaff(): IccStaffRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_FALLBACK_STAFF_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as IccStaffRecord[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalFallbackStaff(records: IccStaffRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_FALLBACK_STAFF_KEY, JSON.stringify(records));
  } catch {
    // Bỏ qua lỗi quota localStorage
  }
}

function saveOneLocalFallbackStaff(record: IccStaffRecord): void {
  const current = readLocalFallbackStaff().filter((item) => item.email !== record.email);
  writeLocalFallbackStaff([record, ...current]);
}

export async function fetchAllStaffUsers(): Promise<{
  items: IccStaffRecord[];
  rulesBlocked: boolean;
}> {
  try {
    const db = getFirebaseDb();
    const q = query(collection(db, STAFF_USERS_COLLECTION), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      ...(d.data() as IccStaffRecord),
      email: d.id,
      pendingRulesSync: false,
    }));
    return { items, rulesBlocked: false };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      return {
        items: readLocalFallbackStaff().map((item) => ({ ...item, pendingRulesSync: true })),
        rulesBlocked: true,
      };
    }
    throw err;
  }
}

export async function provisionStaffUser(
  input: ProvisionStaffInput,
  actorEmail: string
): Promise<ProvisionStaffResult> {
  const email = normalizeStaffEmail(input.email);
  if (!isValidIuhStaffEmail(email, input.allowExternalDomain)) {
    throw new Error('Địa chỉ email phải đúng định dạng hoten@iuh.edu.vn.');
  }
  const fullName = input.fullName.trim();
  if (!fullName) {
    throw new Error('Vui lòng nhập họ và tên chuyên viên.');
  }
  if (input.password.length < 6) {
    throw new Error('Mật khẩu cấp ban đầu phải có ít nhất 6 ký tự.');
  }

  const nowIso = new Date().toISOString();
  const primaryApp = getFirebaseApp();
  const secondaryAppName = `icc-provision-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const secondaryApp = initializeApp(primaryApp.options, secondaryAppName);
  const secondaryAuth = getAuth(secondaryApp);
  const secondaryDb = getFirestore(secondaryApp);

  let createdUid = '';
  let directorySynced = false;
  let rulesBlocked = false;
  let record: IccStaffRecord;

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, input.password);
    createdUid = cred.user.uid;
    await updateProfile(cred.user, { displayName: fullName });

    record = {
      email,
      uid: createdUid,
      fullName,
      department: input.department.trim() || 'Trung tâm Thông tin - Truyền thông (ICC)',
      role: input.role,
      modules: input.modules,
      status: 'active',
      mustChangePassword: input.mustChangePassword,
      passwordChangedAt: null,
      lastLoginAt: null,
      createdAt: nowIso,
      createdBy: actorEmail,
      updatedAt: nowIso,
      note: input.note?.trim() || '',
    };

    try {
      const db = getFirebaseDb();
      await setDoc(doc(db, STAFF_USERS_COLLECTION, email), record);
      directorySynced = true;
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        rulesBlocked = true;
      } else {
        throw err;
      }
    }

    if (directorySynced) {
      // Ghi sẵn hồ sơ cá nhân trong users/{uid}/profile/info sau khi đã có bản ghi icc_staff_users active
      await setDoc(doc(secondaryDb, 'users', createdUid, 'profile', 'info'), {
        email,
        fullName,
        department: record.department,
        role: input.role,
        modules: input.modules,
        mustChangePassword: input.mustChangePassword,
        passwordChangedAt: null,
        createdAt: nowIso,
        createdBy: actorEmail,
        updatedAt: nowIso,
      }).catch(() => undefined);
    }
  } finally {
    await signOut(secondaryAuth).catch(() => {});
    await deleteApp(secondaryApp).catch(() => {});
  }

  if (rulesBlocked) {
    const pendingRec = { ...record, pendingRulesSync: true };
    saveOneLocalFallbackStaff(pendingRec);
    return { record: pendingRec, directorySynced: false, rulesBlocked: true };
  }

  return { record, directorySynced: true, rulesBlocked: false };
}

export async function syncLocalDraftsToDirectory(actorEmail: string): Promise<number> {
  const drafts = readLocalFallbackStaff();
  if (drafts.length === 0) return 0;
  const db = getFirebaseDb();
  let synced = 0;
  for (const item of drafts) {
    const clean: IccStaffRecord = {
      ...item,
      updatedAt: new Date().toISOString(),
      createdBy: item.createdBy || actorEmail,
    };
    delete clean.pendingRulesSync;
    await setDoc(doc(db, STAFF_USERS_COLLECTION, clean.email), clean, { merge: true });
    synced += 1;
  }
  writeLocalFallbackStaff([]);
  return synced;
}

export async function upsertStaffDirectoryRecord(
  record: Omit<IccStaffRecord, 'createdAt' | 'updatedAt'> & {
    createdAt?: string;
  }
): Promise<IccStaffRecord> {
  const email = normalizeStaffEmail(record.email);
  const nowIso = new Date().toISOString();
  const payload: IccStaffRecord = {
    ...record,
    email,
    createdAt: record.createdAt || nowIso,
    updatedAt: nowIso,
  };
  delete payload.pendingRulesSync;
  const db = getFirebaseDb();
  await setDoc(doc(db, STAFF_USERS_COLLECTION, email), payload, { merge: true });
  return payload;
}

export async function updateStaffDirectoryProfile(
  email: string,
  updates: Partial<
    Pick<
      IccStaffRecord,
      'fullName' | 'department' | 'role' | 'modules' | 'status' | 'mustChangePassword' | 'note'
    >
  >
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, STAFF_USERS_COLLECTION, email.trim().toLowerCase()), {
    ...updates,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteStaffDirectoryEntry(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  try {
    const db = getFirebaseDb();
    await deleteDoc(doc(db, STAFF_USERS_COLLECTION, cleanEmail));
  } catch (err) {
    if (!isPermissionDeniedError(err)) throw err;
  }
  const remaining = readLocalFallbackStaff().filter((item) => item.email !== cleanEmail);
  writeLocalFallbackStaff(remaining);
}

export async function sendStaffPasswordReset(email: string): Promise<void> {
  const clean = normalizeStaffEmail(email);
  await sendPasswordResetEmail(getFirebaseAuth(), clean);
}

export async function fetchMyStaffProfile(user: User): Promise<{
  profile: Partial<IccStaffRecord> | null;
  disabled: boolean;
}> {
  const db = getFirebaseDb();
  const email = (user.email || '').trim().toLowerCase();

  const [dirRes, privateRes] = await Promise.allSettled([
    email ? getDoc(doc(db, STAFF_USERS_COLLECTION, email)) : Promise.resolve(null),
    getDoc(doc(db, 'users', user.uid, 'profile', 'info')),
  ]);

  const dirData =
    dirRes.status === 'fulfilled' && dirRes.value && dirRes.value.exists()
      ? (dirRes.value.data() as IccStaffRecord)
      : null;

  const privateData =
    privateRes.status === 'fulfilled' && privateRes.value && privateRes.value.exists()
      ? (privateRes.value.data() as Partial<IccStaffRecord>)
      : null;

  if (dirData?.status === 'disabled') {
    return { profile: dirData, disabled: true };
  }

  const latestPwChange =
    privateData?.passwordChangedAt && dirData?.passwordChangedAt
      ? privateData.passwordChangedAt > dirData.passwordChangedAt
        ? privateData.passwordChangedAt
        : dirData.passwordChangedAt
      : privateData?.passwordChangedAt || dirData?.passwordChangedAt || '';

  const mustChangePassword =
    latestPwChange && (!dirData?.updatedAt || latestPwChange >= dirData.updatedAt)
      ? false
      : Boolean(dirData?.mustChangePassword ?? privateData?.mustChangePassword);

  const merged: Partial<IccStaffRecord> | null =
    dirData || privateData
      ? {
          ...(privateData || {}),
          ...(dirData || {}),
          email: email || dirData?.email || privateData?.email || '',
          fullName:
            dirData?.fullName ||
            privateData?.fullName ||
            user.displayName ||
            (email ? email.split('@')[0] : ''),
          mustChangePassword,
        }
      : null;

  return { profile: merged, disabled: false };
}

export async function stampStaffLogin(user: User): Promise<void> {
  const nowIso = new Date().toISOString();
  const db = getFirebaseDb();
  const email = (user.email || '').trim().toLowerCase();

  await Promise.allSettled([
    setDoc(
      doc(db, 'users', user.uid, 'profile', 'info'),
      {
        email,
        fullName: user.displayName || (email ? email.split('@')[0] : 'Chuyên viên ICC'),
        lastLoginAt: nowIso,
        updatedAt: nowIso,
      },
      { merge: true }
    ),
    email
      ? updateDoc(doc(db, STAFF_USERS_COLLECTION, email), {
          uid: user.uid,
          lastLoginAt: nowIso,
          updatedAt: nowIso,
        })
      : Promise.resolve(),
  ]);
}

export async function changeOwnPasswordAndSync(params: {
  user: User;
  currentPassword: string;
  newPassword: string;
  fullName?: string;
}): Promise<void> {
  const { user, currentPassword, newPassword, fullName } = params;
  if (!user.email) {
    throw new Error('Tài khoản hiện tại không có địa chỉ email đăng nhập.');
  }
  if (!currentPassword) {
    throw new Error('Vui lòng nhập mật khẩu hiện tại.');
  }
  if (newPassword.length < 6) {
    throw new Error('Mật khẩu mới phải có ít nhất 6 ký tự.');
  }
  if (newPassword === currentPassword) {
    throw new Error('Mật khẩu mới không được trùng với mật khẩu hiện tại.');
  }

  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);

  const trimmedName = fullName?.trim();
  if (trimmedName && trimmedName !== (user.displayName || '').trim()) {
    await updateProfile(user, { displayName: trimmedName });
  }

  const nowIso = new Date().toISOString();
  const db = getFirebaseDb();
  const email = user.email.trim().toLowerCase();

  await Promise.allSettled([
    setDoc(
      doc(db, 'users', user.uid, 'profile', 'info'),
      {
        email,
        ...(trimmedName ? { fullName: trimmedName } : {}),
        mustChangePassword: false,
        passwordChangedAt: nowIso,
        updatedAt: nowIso,
      },
      { merge: true }
    ),
    updateDoc(doc(db, STAFF_USERS_COLLECTION, email), {
      uid: user.uid,
      ...(trimmedName ? { fullName: trimmedName } : {}),
      mustChangePassword: false,
      passwordChangedAt: nowIso,
      updatedAt: nowIso,
    }),
  ]);
}

export async function updateOwnDisplayNameAndProfile(params: {
  user: User;
  fullName: string;
}): Promise<void> {
  const { user, fullName } = params;
  const trimmedName = fullName.trim();
  if (!trimmedName) {
    throw new Error('Họ và tên không được để trống.');
  }
  await updateProfile(user, { displayName: trimmedName });

  const nowIso = new Date().toISOString();
  const db = getFirebaseDb();
  const email = (user.email || '').trim().toLowerCase();

  await Promise.allSettled([
    setDoc(
      doc(db, 'users', user.uid, 'profile', 'info'),
      {
        email,
        fullName: trimmedName,
        updatedAt: nowIso,
      },
      { merge: true }
    ),
    email
      ? updateDoc(doc(db, STAFF_USERS_COLLECTION, email), {
          uid: user.uid,
          fullName: trimmedName,
          updatedAt: nowIso,
        })
      : Promise.resolve(),
  ]);
}
