export const PHOTO_SLOTS_COLLECTION = 'icc_photo_slots';
export const PHOTO_BOOKINGS_COLLECTION = 'icc_photo_bookings';

export const PHOTO_MIN_ADVANCE_DAYS = 7;

export type PhotoUnitType =
  | 'khoa_vien'
  | 'phong_ban'
  | 'trung_tam'
  | 'doan_hoi'
  | 'clb_khac';

export type PhotoEventCategory =
  | 'hoi_nghi_hoi_thao'
  | 'ky_ket_hop_tac'
  | 'le_tuyen_duong'
  | 'don_doan_khach'
  | 'hoat_dong_sv'
  | 'khac';

export type PhotoBookingStatus =
  | 'pending'
  | 'approved'
  | 'completed'
  | 'rejected'
  | 'cancelled';

export const PHOTO_UNIT_TYPE_LABELS: Record<PhotoUnitType, string> = {
  khoa_vien: 'Khoa / Viện đào tạo',
  phong_ban: 'Phòng / Ban chức năng',
  trung_tam: 'Trung tâm trực thuộc',
  doan_hoi: 'Đoàn Thanh niên - Hội Sinh viên',
  clb_khac: 'Câu lạc bộ / Đơn vị phối hợp',
};

export const PHOTO_EVENT_CATEGORY_LABELS: Record<PhotoEventCategory, string> = {
  hoi_nghi_hoi_thao: 'Hội nghị / Hội thảo khoa học',
  ky_ket_hop_tac: 'Lễ ký kết / Hợp tác doanh nghiệp',
  le_tuyen_duong: 'Lễ khai giảng / Trao bằng / Tuyên dương',
  don_doan_khach: 'Đón tiếp & Làm việc đoàn khách',
  hoat_dong_sv: 'Hoạt động Sinh viên / Đoàn - Hội',
  khac: 'Sự kiện / Hoạt động khác',
};

export const PHOTO_STATUS_LABELS: Record<PhotoBookingStatus, string> = {
  pending: 'Chờ tiếp nhận',
  approved: 'Đã xếp lịch chụp',
  completed: 'Đã chụp & trả ảnh',
  rejected: 'Không bố trí được',
  cancelled: 'Đã hủy',
};

export const PHOTO_LOCATION_PRESETS: string[] = [
  'Hội trường E4',
  'Phòng Truyền thống (Nhà H)',
  'Phòng họp Tầng 4 (Nhà T)',
  'Sảnh Nhà E / V1',
  'Nhà Văn hóa Sinh viên',
  'Khuôn viên Cơ sở chính IUH',
];

export const PHOTO_CREW_PRESETS: string[] = [
  'Hà Hữu Tài',
  'Phan Minh Trí',
  'Tổ Nhiếp ảnh ICC',
];

export const PHOTO_BOOKING_RULES: string[] = [
  'Khoa, Viện, Đơn vị đăng ký trực tuyến trước tối thiểu 7 ngày so với ngày tổ chức để ICC chủ động sắp xếp nhân sự chụp hình.',
  'Cung cấp chính xác thời gian đón khách/khai mạc, địa điểm cụ thể và SĐT đầu mối tại hiện trường.',
  'Sau khi biên tập xong, link Album ảnh Google Photos được cập nhật tại mục Lịch chụp hình & Tra cứu (theo SĐT hoặc Mã phiếu ICC-CH-...) và gửi qua email liên hệ.',
];

export function generatePhotoRefCode(now = new Date()): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `ICC-CH-${yy}${mm}${dd}-${rand}`;
}
