import type {
  EventBookingStatus,
  EventComplianceChecklist,
  EventLocationSpec,
  EventNotificationConfig,
  EventSetupFormat,
  PostEventStatus,
} from './event-booking-types';

export const ICC_EVENT_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/1RAm-KdFTL0UsPaBShRwj3zrEmuOoGAsq?usp=sharing';

export const ICC_REGULATION_PDF_URL =
  'https://media.iuh.edu.vn/Media/1_eOffice_IUH/EOffice/ThongBao/202503/Documents/qd-919-2025-20250327042405-e.pdf';

export interface MatrixColumnGroup {
  cluster: string;
  capacityHint?: string;
  columns: Array<{
    id: string;
    label: string;
  }>;
}

export const BAN_BOOTH_MATRIX_GROUPS: MatrixColumnGroup[] = [
  {
    cluster: 'NHÀ H',
    capacityHint: 'tối đa 02 bàn 1,2 x 2m',
    columns: [
      { id: 'nha_h_a', label: 'Phía nhà A' },
      { id: 'nha_h_b', label: 'Phía nhà B' },
    ],
  },
  {
    cluster: 'NHÀ D',
    capacityHint: 'tối đa 02 bàn 1,2 x 2m',
    columns: [
      { id: 'nha_d_x', label: 'Phía nhà X' },
      { id: 'nha_d_vhsv', label: 'Phía nhà VHSV' },
    ],
  },
  {
    cluster: 'NHÀ F',
    capacityHint: 'tối đa 02 bàn 1,2 x 2m',
    columns: [
      { id: 'nha_f_vhsv', label: 'Phía nhà VHSV' },
      { id: 'nha_f_c', label: 'Phía nhà C' },
    ],
  },
  {
    cluster: 'NHÀ VHSV',
    capacityHint: 'Tối đa 02 bàn 1,2 x 2m hoặc 01 booth',
    columns: [
      { id: 'vhsv_d', label: 'Phía nhà D' },
      { id: 'vhsv_f', label: 'Phía nhà F' },
    ],
  },
  {
    cluster: 'SỰ KIỆN',
    columns: [
      { id: 'sk_a7', label: 'A7' },
      { id: 'sk_e4', label: 'E4' },
    ],
  },
  {
    cluster: 'NVD',
    capacityHint: 'CS Nguyễn Văn Dung',
    columns: [{ id: 'nvd', label: '' }],
  },
  {
    cluster: 'TRƯỚC/SAU NHÀ E',
    capacityHint: 'Booth 3x3m',
    columns: [{ id: 'nha_e_thang_cuon', label: 'Cạnh đầu thang cuốn' }],
  },
];

export const BACKDROP_MATRIX_GROUPS: MatrixColumnGroup[] = [
  {
    cluster: 'NHÀ H',
    columns: [
      { id: 'bd_h_sanh', label: 'Sảnh chính' },
      { id: 'bd_h_alu', label: 'Tường Alu (Hướng nhà B)' },
    ],
  },
  {
    cluster: 'NHÀ E',
    columns: [
      { id: 'bd_e_xeo_b', label: 'Xéo (Hướng nhà B)' },
      { id: 'bd_e_giua', label: 'Giữa' },
      { id: 'bd_e_xeo_f', label: 'Xéo (Hướng nhà F)' },
    ],
  },
  {
    cluster: 'NHÀ D',
    columns: [
      { id: 'bd_d_alu', label: 'Tường Alu (Hướng nhà E)' },
      { id: 'bd_d_cauthang', label: 'Cầu thang (Hướng Nhà VHSV)' },
    ],
  },
  {
    cluster: 'NHÀ XE TRUNG TÂM',
    columns: [
      { id: 'bd_xe_f', label: 'Phía nhà F' },
      { id: 'bd_xe_h', label: 'Phía nhà H' },
    ],
  },
  {
    cluster: 'NHÀ B',
    columns: [{ id: 'bd_b_nc3', label: 'Vách Phòng NC3' }],
  },
];

export const EVENT_SLOTS_COLLECTION = 'icc_event_slots';
export const EVENT_REGISTRATIONS_COLLECTION = 'icc_event_registrations';
export const EVENT_CONFIG_COLLECTION = 'icc_event_config';
export const EVENT_CONFIG_DOC_ID = 'notification';
export const EVENT_LOGS_COLLECTION = 'icc_event_activity_logs';

export const EVENT_LOCATIONS: EventLocationSpec[] = [
  // Nhóm Đặt Bàn / Booth (12 vị trí từ Google Sheet 'Đặt bàn')
  {
    id: 'nha_h_a',
    name: 'Nhà H — Phía nhà A',
    shortName: 'Nhà H (Phía A)',
    cluster: 'Nhà H',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m)',
    maxTables: 2,
    dimensions: '1,2 x 2m / bàn',
    legacyColumnLabel: 'Phía nhà A',
  },
  {
    id: 'nha_h_b',
    name: 'Nhà H — Phía nhà B',
    shortName: 'Nhà H (Phía B)',
    cluster: 'Nhà H',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m)',
    maxTables: 2,
    dimensions: '1,2 x 2m / bàn',
    legacyColumnLabel: 'Phía nhà B',
  },
  {
    id: 'nha_d_x',
    name: 'Nhà D — Phía nhà X',
    shortName: 'Nhà D (Phía X)',
    cluster: 'Nhà D',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m)',
    maxTables: 2,
    dimensions: '1,2 x 2m / bàn',
    legacyColumnLabel: 'Phía nhà X',
  },
  {
    id: 'nha_d_vhsv',
    name: 'Nhà D — Phía nhà VHSV',
    shortName: 'Nhà D (Phía VHSV)',
    cluster: 'Nhà D',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m)',
    maxTables: 2,
    dimensions: '1,2 x 2m / bàn',
    legacyColumnLabel: 'Phía nhà VHSV',
  },
  {
    id: 'nha_f_vhsv',
    name: 'Nhà F — Phía nhà VHSV',
    shortName: 'Nhà F (Phía VHSV)',
    cluster: 'Nhà F',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m)',
    maxTables: 2,
    dimensions: '1,2 x 2m / bàn',
    legacyColumnLabel: 'Phía nhà VHSV',
  },
  {
    id: 'nha_f_c',
    name: 'Nhà F — Phía nhà C',
    shortName: 'Nhà F (Phía C)',
    cluster: 'Nhà F',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m)',
    maxTables: 2,
    dimensions: '1,2 x 2m / bàn',
    legacyColumnLabel: 'Phía nhà C',
  },
  {
    id: 'vhsv_d',
    name: 'Nhà VHSV — Phía nhà D',
    shortName: 'VHSV (Phía D)',
    cluster: 'Nhà VHSV',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m) hoặc 01 booth',
    maxTables: 2,
    dimensions: '1,2 x 2m hoặc 01 booth',
    legacyColumnLabel: 'Phía nhà D',
  },
  {
    id: 'vhsv_f',
    name: 'Nhà VHSV — Phía nhà F',
    shortName: 'VHSV (Phía F)',
    cluster: 'Nhà VHSV',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m) hoặc 01 booth',
    maxTables: 2,
    dimensions: '1,2 x 2m hoặc 01 booth',
    legacyColumnLabel: 'Phía nhà F',
  },
  {
    id: 'sk_a7',
    name: 'Sự kiện — A7',
    shortName: 'Sự kiện A7',
    cluster: 'Sự kiện',
    spaceCategory: 'ban_booth',
    capacityRule: 'Khu vực Sự kiện (A7)',
    legacyColumnLabel: 'A7',
  },
  {
    id: 'sk_e4',
    name: 'Sự kiện — E4',
    shortName: 'Sự kiện E4',
    cluster: 'Sự kiện',
    spaceCategory: 'ban_booth',
    capacityRule: 'Khu vực Sự kiện (E4)',
    legacyColumnLabel: 'E4',
  },
  {
    id: 'nvd',
    name: 'NVD — CS Nguyễn Văn Dung',
    shortName: 'NVD (CS Nguyễn Văn Dung)',
    cluster: 'NVD',
    spaceCategory: 'ban_booth',
    capacityRule: 'CS Nguyễn Văn Dung',
    legacyColumnLabel: 'NVD',
  },
  {
    id: 'nha_e_thang_cuon',
    name: 'Trước/Sau Nhà E — Cạnh đầu thang cuốn',
    shortName: 'Trước/Sau Nhà E (Thang cuốn)',
    cluster: 'Nhà E',
    spaceCategory: 'ban_booth',
    capacityRule: 'Booth 3x3m',
    maxTables: 1,
    dimensions: 'Booth 3 x 3m',
    legacyColumnLabel: 'Cạnh đầu thang cuốn',
  },

  // Nhóm Đặt Backdrop (10 vị trí từ Google Sheet 'Đặt Backdrop')
  {
    id: 'bd_h_sanh',
    name: 'Backdrop Nhà H — Sảnh chính',
    shortName: 'BD Nhà H (Sảnh chính)',
    cluster: 'Nhà H',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Sảnh chính',
  },
  {
    id: 'bd_h_alu',
    name: 'Backdrop Nhà H — Tường Alu (Hướng nhà B)',
    shortName: 'BD Nhà H (Tường Alu)',
    cluster: 'Nhà H',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Tường Alu(Hướng nhà B)',
  },
  {
    id: 'bd_e_xeo_b',
    name: 'Backdrop Nhà E — Xéo (Hướng nhà B)',
    shortName: 'BD Nhà E (Xéo nhà B)',
    cluster: 'Nhà E',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Xéo(Hướng nhà B)',
  },
  {
    id: 'bd_e_giua',
    name: 'Backdrop Nhà E — Giữa',
    shortName: 'BD Nhà E (Giữa)',
    cluster: 'Nhà E',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Giữa',
  },
  {
    id: 'bd_e_xeo_f',
    name: 'Backdrop Nhà E — Xéo (Hướng nhà F)',
    shortName: 'BD Nhà E (Xéo nhà F)',
    cluster: 'Nhà E',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Xéo(Hướng nhà F)',
  },
  {
    id: 'bd_d_alu',
    name: 'Backdrop Nhà D — Tường Alu (Hướng nhà E)',
    shortName: 'BD Nhà D (Tường Alu)',
    cluster: 'Nhà D',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Tường Alu(Hướng nhà E)',
  },
  {
    id: 'bd_d_cauthang',
    name: 'Backdrop Nhà D — Cầu thang (Hướng Nhà VHSV)',
    shortName: 'BD Nhà D (Cầu thang)',
    cluster: 'Nhà D',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Cầu thang(Hướng Nhà VHSV)',
  },
  {
    id: 'bd_xe_f',
    name: 'Backdrop Nhà xe Trung tâm — Phía nhà F',
    shortName: 'BD Nhà xe (Phía F)',
    cluster: 'Nhà xe Trung tâm',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Phía nhà F',
  },
  {
    id: 'bd_xe_h',
    name: 'Backdrop Nhà xe Trung tâm — Phía nhà H',
    shortName: 'BD Nhà xe (Phía H)',
    cluster: 'Nhà xe Trung tâm',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Phía nhà H',
  },
  {
    id: 'bd_b_nc3',
    name: 'Backdrop Nhà B — Vách Phòng NC3',
    shortName: 'BD Nhà B (Vách NC3)',
    cluster: 'Nhà B',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Vách Phòng NC3',
  },
];

export const LOCATION_MAP: Record<string, EventLocationSpec> = Object.fromEntries(
  EVENT_LOCATIONS.map((loc) => [loc.id, loc])
);

export const SETUP_FORMAT_LABELS: Record<EventSetupFormat, string> = {
  ban_12x20: 'Đặt bàn (tối đa 02 bàn 1,2 x 2m)',
  booth_3x3: 'Booth tiêu chuẩn (3 x 3m)',
  booth_lon: 'Booth quy mô lớn / Khu sự kiện',
  backdrop: 'Đặt Backdrop sân trường',
  ket_hop: 'Kết hợp Bàn / Booth & Backdrop',
};

export interface RequiredScanDocumentItem {
  key: string;
  label: string;
  group: 'base' | 'sampling';
}

/** Trả về danh sách bản scan hồ sơ cần chuẩn bị đúng theo quy trình ICC. */
export function getRequiredScanDocuments(params: {
  setupFormat: EventSetupFormat;
  spaceCategory?: 'ban_booth' | 'backdrop';
  samplingCosmetics?: boolean;
  samplingFood?: boolean;
}): RequiredScanDocumentItem[] {
  const isBanOnly = params.spaceCategory !== 'backdrop' && params.setupFormat === 'ban_12x20';
  const docs: RequiredScanDocumentItem[] = isBanOnly
    ? [
        { key: 'thu_ngo', label: 'Thư ngỏ', group: 'base' },
        { key: 'danh_sach_nhan_su', label: 'Danh sách nhân sự', group: 'base' },
      ]
    : [
        { key: 'thu_ngo', label: 'Thư ngỏ', group: 'base' },
        {
          key: 'bien_ban_phoi_hop',
          label: 'Biên bản phối hợp cho đối tác vào trường',
          group: 'base',
        },
        {
          key: 'cam_ket_an_toan',
          label: 'Mẫu cam kết an toàn thi công',
          group: 'base',
        },
        { key: 'danh_sach_nhan_su', label: 'Danh sách nhân sự', group: 'base' },
      ];

  if (params.samplingCosmetics) {
    docs.push({
      key: 'hoa_my_pham',
      label: 'Bản công bố & Kiểm định chất lượng (Hóa mỹ phẩm)',
      group: 'sampling',
    });
  }
  if (params.samplingFood) {
    docs.push({
      key: 'do_an_thuc_uong',
      label: 'Bản công bố & Kiểm định an toàn thực phẩm (Đồ ăn / Thức uống)',
      group: 'sampling',
    });
  }
  return docs;
}

/** Chuẩn hóa URL link Google Drive / hồ sơ scan công khai (chỉ chấp nhận http/https). */
export function sanitizePublicHttpUrl(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export const STATUS_LABELS: Record<EventBookingStatus, string> = {
  pending: 'Chờ kiểm tra hồ sơ',
  coordinating: 'Đang lấy ý kiến đơn vị',
  submitted_bgh: 'Đang trình Ban Giám hiệu',
  approved: 'Đã duyệt tổ chức',
  completed: 'Đã nghiệm thu hoàn trả',
  rejected: 'Từ chối',
  cancelled: 'Đã hủy',
};

export const STATUS_STYLES: Record<
  EventBookingStatus,
  { bg: string; text: string; border: string }
> = {
  pending: { bg: '#fffbeb', text: '#92400e', border: '#fcd34d' },
  coordinating: { bg: '#eff6ff', text: '#1d4ed8', border: '#bfdbfe' },
  submitted_bgh: { bg: '#f5f3ff', text: '#6d28d9', border: '#ddd6fe' },
  approved: { bg: '#f0fdf4', text: '#166534', border: '#86efac' },
  completed: { bg: '#f1f5f9', text: '#334155', border: '#cbd5e1' },
  rejected: { bg: '#fef2f2', text: '#991b1b', border: '#fecaca' },
  cancelled: { bg: '#f8fafc', text: '#64748b', border: '#e2e8f0' },
};

export const POST_EVENT_STATUS_LABELS: Record<PostEventStatus, string> = {
  pending: 'Chưa hậu kiểm',
  good: 'Hoàn trả sạch đẹp, đúng cam kết',
  reminder: 'Có nhắc nhở bằng văn bản',
  violation: 'Vi phạm / Tạm ngừng hợp tác',
};

export const DEFAULT_CHECKLIST: EventComplianceChecklist = {
  thuNgo: false,
  camKetAnToan: false,
  danhSachNhanSu: false,
  yKienPhongDichVu: false,
  yKienPhongQuanTri: false,
  yKienPhongKtx: false,
  toTrinhBgh: false,
  nghiemThuMatBang: false,
};

export const ICC_COORDINATOR_PRESETS = [
  'Phan Minh Trí',
  'Nguyễn Thị Thương',
  'Huỳnh Phú Vinh',
  'Hoàng (ICC)',
  'Tân (ICC)',
];

export const ACTIVE_LOCKING_STATUSES: EventBookingStatus[] = [
  'pending',
  'coordinating',
  'submitted_bgh',
  'approved',
];

/** Chỉ hiển thị công khai ra bảng lịch / trang chủ khi hồ sơ đã duyệt hoặc là lịch trường / nghỉ lễ. */
export function isPubliclyVisibleSlot(rec: {
  status: EventBookingStatus;
  isHolidayBlock?: boolean;
}): boolean {
  return (
    Boolean(rec.isHolidayBlock) ||
    rec.status === 'approved' ||
    rec.status === 'completed'
  );
}

export const DEFAULT_EVENT_NOTIFICATION_CONFIG: EventNotificationConfig = {
  enabled: false,
  provider: 'emailjs',
  recipientEmails: [],
  ledNotifyEmails: [],
  photoNotifyEmails: [],
  emailjsServiceId: '',
  emailjsTemplateStaffId: '',
  emailjsTemplateUserId: '',
  emailjsPublicKey: '',
  hotlinePhone: '(028) 38940 390 - Nội bộ 829 / 145',
  hotlineEmail: 'dhcn@iuh.edu.vn',
  zaloContacts: [
    { name: 'Trung tâm TT-TT (ICC)', phone: '02838940390', role: 'Điều phối sự kiện sân trường' },
  ],
  tenDayRuleMode: 'advisory',
  showHomeQuickLink: true,
  rulesSummary: [
    'Kiểm tra lịch trống trên Cổng sự kiện trước khi nộp hồ sơ đăng ký (khuyến nghị gửi sớm trước ngày tổ chức).',
    'Đặt bàn: chuẩn bị bản scan Thư ngỏ và Danh sách nhân sự. Đặt Booth: Thư ngỏ, Biên bản phối hợp cho đối tác vào trường, Mẫu cam kết an toàn thi công và Danh sách nhân sự.',
    'Có phát sản phẩm dùng thử: Hóa mỹ phẩm cần Bản công bố & Kiểm định chất lượng; Đồ ăn/thức uống cần Bản công bố & Kiểm định an toàn thực phẩm.',
    'Tất cả hồ sơ gửi bản scan qua link Google Drive công khai hoặc gửi trực tiếp qua Email Trung tâm TT-TT (dhcn@iuh.edu.vn).',
  ],
};

export function getLocationName(id: string): string {
  return LOCATION_MAP[id]?.name || id;
}

export function getLocationShortName(id: string): string {
  return LOCATION_MAP[id]?.shortName || id;
}

export function getTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Trả về chuỗi YYYY-MM-DD lệch daysOffset ngày so với hôm nay (giờ Việt Nam). */
export function getOffsetIsoDate(daysOffset: number): string {
  const base = new Date(Date.now() + daysOffset * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(base);
}

export function formatDisplayDate(isoDate?: string): string {
  if (!isoDate) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(isoDate)) {
    const [y, m, d] = isoDate.slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  }
  return isoDate;
}

export function formatWeekdayVi(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  return days[d.getDay()] || '';
}

export function timeToMinutes(time?: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((time || '').trim());
  if (!m) return 0;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

/**
 * Đếm số ngày làm việc (Thứ Hai - Thứ Sáu) từ fromIso đến targetIso (không tính ngày bắt đầu).
 */
export function countWorkingDaysBetween(fromIso: string, targetIso: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromIso) || !/^\d{4}-\d{2}-\d{2}$/.test(targetIso)) {
    return 0;
  }
  if (targetIso <= fromIso) return 0;
  const cur = new Date(`${fromIso}T00:00:00`);
  const end = new Date(`${targetIso}T00:00:00`);
  let count = 0;
  while (cur < end) {
    cur.setDate(cur.getDate() + 1);
    const day = cur.getDay();
    if (day !== 0 && day !== 6) {
      count += 1;
    }
  }
  return count;
}

export function expandDatesBetween(
  startIso: string,
  endIso: string,
  dayFilter: 'all' | 'weekdays' | 'weekends' = 'all',
  maxDays = 60
): string[] {
  if (!startIso || !endIso || endIso < startIso) return [];
  const res: string[] = [];
  const cur = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  while (cur <= end && res.length < maxDays) {
    const day = cur.getDay();
    const keep =
      dayFilter === 'all' ||
      (dayFilter === 'weekdays' && day >= 1 && day <= 5) ||
      (dayFilter === 'weekends' && (day === 0 || day === 6));
    if (keep) {
      res.push(
        `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`
      );
    }
    cur.setDate(cur.getDate() + 1);
  }
  return res;
}

/** Sinh mã hồ sơ ngắn gọn dạng SK-XXXXX (5 chữ số) dễ đọc và dễ tra cứu. */
export function buildEventRefCode(): string {
  const rand = Math.floor(10000 + Math.random() * 90000);
  return `SK-${rand}`;
}

/** Chuẩn hóa số điện thoại Việt Nam về dạng chữ số (ví dụ +84901234567 -> 0901234567). */
export function normalizePhoneDigits(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('84') && digits.length >= 10 && digits.length <= 12) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

/** Nhận diện chuỗi truy vấn có phải là số điện thoại hay không (>= 8 chữ số hợp lệ). */
export function isPhoneLookupQuery(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed || /[a-zA-Z]/.test(trimmed)) return false;
  if (!/^[\d\s.+()-]+$/.test(trimmed)) return false;
  const normalized = normalizePhoneDigits(trimmed);
  return normalized.length >= 8 && normalized.length <= 15;
}

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function sha256HexUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (v: number, n: number) => (v >>> n) | (v << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, '0')).join('');
}

/** Sinh token băm cố định từ SĐT (không lộ số rõ trong collection công khai). */
export function buildPhoneLookupToken(phone: string): string {
  const normalized = normalizePhoneDigits(phone);
  if (normalized.length < 8) return '';
  return `ph_${sha256HexUtf8(`iuh-icc-sk-v1:${normalized}`).slice(0, 24)}`;
}

/** Tạo danh sách token duy nhất từ một hoặc nhiều SĐT liên hệ/giám sát. */
export function buildPhoneLookupHashes(phones: Array<string | undefined | null>): string[] {
  const set = new Set<string>();
  for (const p of phones) {
    if (!p) continue;
    const token = buildPhoneLookupToken(p);
    if (token) set.add(token);
  }
  return Array.from(set);
}

export function getMondayIso(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
