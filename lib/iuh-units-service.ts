import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { getFirebaseDb } from './firebase';
import type { LedUnitType } from './led-booking-constants';

export const UNITS_CONFIG_COLLECTION = 'icc_event_config';
export const UNITS_CONFIG_DOC_ID = 'iuh_units_directory';
const UNITS_LOCAL_CACHE_KEY = 'icc_iuh_units_directory_v1';

export type IuhUnitCategory =
  | 'khoa_vien'
  | 'phong_ban'
  | 'trung_tam'
  | 'doan_hoi'
  | 'don_vi_khac';

export interface IuhUnitItem {
  id: string;
  name: string;
  category: IuhUnitCategory;
  active: boolean;
  order: number;
}

export const IUH_UNIT_CATEGORY_LABELS: Record<IuhUnitCategory, string> = {
  khoa_vien: 'Khoa / Viện đào tạo',
  phong_ban: 'Phòng / Ban chức năng',
  trung_tam: 'Trung tâm trực thuộc',
  doan_hoi: 'Đoàn thể - Công đoàn',
  don_vi_khac: 'Đơn vị trực thuộc khác',
};

export function inferUnitCategory(name: string): IuhUnitCategory {
  const t = name.trim().toLowerCase();
  if (t.startsWith('khoa ') || t.startsWith('viện ')) return 'khoa_vien';
  if (t.startsWith('phòng ') || t.startsWith('văn phòng ')) return 'phong_ban';
  if (t.startsWith('trung tâm ')) return 'trung_tam';
  if (['công đoàn', 'đoàn thanh niên', 'hội sinh viên'].some((k) => t.includes(k))) {
    return 'doan_hoi';
  }
  return 'don_vi_khac';
}

export function mapUnitCategoryToLedType(category: IuhUnitCategory): LedUnitType {
  switch (category) {
    case 'khoa_vien':
      return 'khoa_vien';
    case 'phong_ban':
      return 'phong_ban';
    case 'trung_tam':
      return 'trung_tam';
    case 'doan_hoi':
      return 'doan_hoi';
    default:
      return 'clb_khac';
  }
}

function makeUnitId(name: string, index: number): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `${slug || 'unit'}-${index + 1}`;
}

/**
 * Danh mục chuẩn 45 Khoa / Viện / Phòng ban / Trung tâm IUH đồng bộ từ https://lib.iuh.edu.vn/research-room/booking
 */
const SEED_UNIT_NAMES: readonly string[] = [
  'Khoa Công nghệ Cơ khí',
  'Khoa Công nghệ Điện',
  'Khoa Công nghệ Điện tử',
  'Khoa Công nghệ Động lực',
  'Khoa Công nghệ Hóa học',
  'Khoa Công nghệ May - Thời trang',
  'Khoa Công nghệ Nhiệt - Lạnh',
  'Khoa Công nghệ Thông tin',
  'Khoa Khoa học Cơ bản',
  'Khoa Khoa học Sức khỏe',
  'Khoa Kỹ thuật Xây dựng',
  'Khoa Luật và Khoa học chính trị',
  'Khoa Ngoại ngữ',
  'Khoa Quản trị Kinh doanh',
  'Khoa Thương mại - Du lịch',
  'Viện Công nghệ Sinh học và Thực phẩm',
  'Viện Đào tạo Quốc tế và Sau đại học',
  'Viện Khoa học Công nghệ và Quản lý Môi trường',
  'Viện Tài chính - Kế toán',
  'Phòng Công tác chính trị và Hỗ trợ sinh viên',
  'Phòng Dịch vụ',
  'Phòng Đào tạo',
  'Phòng Kế hoạch - Đầu tư',
  'Phòng Khảo thí và Đảm bảo chất lượng',
  'Phòng Quản lý Khoa học và Hợp tác quốc tế',
  'Phòng Quản lý Ký túc xá',
  'Phòng Quản trị',
  'Phòng Tài chính - Kế toán',
  'Phòng Tổ chức - Hành chính',
  'Văn phòng Đảng - Đoàn thể',
  'Trung tâm Cung ứng dịch vụ Văn hóa - Thể thao',
  'Trung tâm Giáo dục QP & AN',
  'Trung tâm Giáo dục quốc phòng và Thể chất',
  'Trung tâm Kỹ thuật hỗ trợ phát triển công nghiệp khu vực phía Nam',
  'Trung tâm Nghiên cứu và Phát triển công nghệ - Máy công nghiệp',
  'Trung tâm Ngoại ngữ - Tin học',
  'Trung tâm Quản trị Hệ thống',
  'Trung tâm Thông tin - Truyền thông',
  'Trung tâm Thư viện',
  'Công đoàn',
  'Đoàn Thanh niên',
  'Hội Sinh viên',
  'Nhà xuất bản Đại học Công nghiệp TP. Hồ Chí Minh',
  'Tạp chí Khoa học và Công nghệ - IUH',
  'Phước An',
];

export const DEFAULT_IUH_UNITS: IuhUnitItem[] = SEED_UNIT_NAMES.map((name, idx) => ({
  id: makeUnitId(name, idx),
  name,
  category: inferUnitCategory(name),
  active: true,
  order: idx + 1,
}));

function normalizeUnitList(rawList: unknown): IuhUnitItem[] {
  if (!Array.isArray(rawList) || rawList.length === 0) return DEFAULT_IUH_UNITS;
  const cleaned: IuhUnitItem[] = [];
  const seenNames = new Set<string>();

  rawList.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Partial<IuhUnitItem>;
    const name = String(obj.name || '').trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);

    const cat: IuhUnitCategory =
      obj.category && obj.category in IUH_UNIT_CATEGORY_LABELS
        ? obj.category
        : inferUnitCategory(name);

    cleaned.push({
      id: String(obj.id || makeUnitId(name, idx)),
      name,
      category: cat,
      active: obj.active !== false,
      order: Number.isFinite(Number(obj.order)) ? Number(obj.order) : idx + 1,
    });
  });

  return cleaned.length > 0 ? cleaned.sort((a, b) => a.order - b.order) : DEFAULT_IUH_UNITS;
}

export function getCachedIuhUnitsDirectory(): IuhUnitItem[] {
  if (typeof window !== 'undefined') {
    try {
      const cached = window.localStorage.getItem(UNITS_LOCAL_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as { items?: unknown };
        return normalizeUnitList(parsed?.items ?? parsed);
      }
    } catch {
      // ignore
    }
  }
  return DEFAULT_IUH_UNITS;
}

export async function getIuhUnitsDirectory(): Promise<IuhUnitItem[]> {
  try {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, UNITS_CONFIG_COLLECTION, UNITS_CONFIG_DOC_ID));
    if (snap.exists()) {
      const data = snap.data() as { items?: unknown };
      const items = normalizeUnitList(data?.items);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(UNITS_LOCAL_CACHE_KEY, JSON.stringify({ items }));
        } catch {
          // ignore
        }
      }
      return items;
    }
  } catch (err) {
    console.warn('[UnitsDirectory] Không đọc được từ Firestore, dùng danh mục mặc định:', err);
  }
  return getCachedIuhUnitsDirectory();
}

export function subscribeIuhUnitsDirectory(
  onUpdate: (items: IuhUnitItem[]) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const db = getFirebaseDb();
  return onSnapshot(
    doc(db, UNITS_CONFIG_COLLECTION, UNITS_CONFIG_DOC_ID),
    (snap) => {
      const items = snap.exists()
        ? normalizeUnitList((snap.data() as { items?: unknown })?.items)
        : DEFAULT_IUH_UNITS;
      try {
        window.localStorage.setItem(UNITS_LOCAL_CACHE_KEY, JSON.stringify({ items }));
      } catch {
        // ignore
      }
      onUpdate(items);
    },
    () => {
      onUpdate(getCachedIuhUnitsDirectory());
    }
  );
}

export async function saveIuhUnitsDirectory(
  items: IuhUnitItem[],
  updatedBy: string
): Promise<IuhUnitItem[]> {
  const db = getFirebaseDb();
  const normalized = normalizeUnitList(items).map((item, idx) => ({
    ...item,
    order: idx + 1,
  }));
  await setDoc(
    doc(db, UNITS_CONFIG_COLLECTION, UNITS_CONFIG_DOC_ID),
    {
      items: normalized,
      sourceRef: 'https://lib.iuh.edu.vn/research-room/booking',
      updatedAt: new Date().toISOString(),
      updatedBy,
    },
    { merge: true }
  );
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        UNITS_LOCAL_CACHE_KEY,
        JSON.stringify({ items: normalized })
      );
    } catch {
      // ignore
    }
  }
  return normalized;
}
