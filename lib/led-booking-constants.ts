export const LED_SLOTS_COLLECTION = 'icc_led_slots';
export const LED_BOOKINGS_COLLECTION = 'icc_led_bookings';

export type LedUnitType =
  | 'khoa_vien'
  | 'phong_ban'
  | 'trung_tam'
  | 'doan_hoi'
  | 'clb_khac';

export type LedBookingStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export const LED_UNIT_TYPE_LABELS: Record<LedUnitType, string> = {
  khoa_vien: 'Khoa / Viện đào tạo',
  phong_ban: 'Phòng / Ban chức năng',
  trung_tam: 'Trung tâm trực thuộc',
  doan_hoi: 'Đoàn Thanh niên - Hội Sinh viên',
  clb_khac: 'Câu lạc bộ / Đơn vị phối hợp',
};

export const LED_STATUS_LABELS: Record<LedBookingStatus, string> = {
  pending: 'Chờ tiếp nhận',
  approved: 'Đã duyệt phát LED',
  rejected: 'Yêu cầu chỉnh file',
  cancelled: 'Đã hủy',
};

export const LED_NHA_H_SPECS = {
  screenName: 'Màn hình LED Phòng Truyền thống Nhà H (TTV - ĐHCN TP.HCM)',
  combinedWidth: 3328,
  combinedHeight: 832,
  combinedNotationDocx: '832 × 3328 px (Cao × Rộng)',
  combinedNotationVideo: '3328 × 832 px (Rộng × Cao · Tỉ lệ 4:1)',
  topScreen: {
    label: 'MHL lớn (trên)',
    width: 3328,
    height: 768,
    ratio: '13:3 (~4.33:1)',
  },
  aluGap: {
    label: 'Phần Alu ngăn cách',
    note: 'Khe cơ khí phân tách 2 cụm module LED, không hiển thị điểm ảnh.',
  },
  bottomScreen: {
    label: 'MHL nhỏ (dưới - dải chữ chạy)',
    width: 3328,
    height: 64,
    ratio: '52:1',
  },
  recommendedFormats: {
    videoContainer: '.mov (Apple ProRes 422 HQ) hoặc .mp4 (H.264 bit-rate cao)',
    imageFormat: '.png hoặc .jpg đúng chuẩn 3328 × 832 px',
    frameRate: '30.00 fps',
    colorSpace: 'BT.709 (10-bit yuv422p10le khuyến nghị cho ProRes)',
    loopDuration: '24.000 giây (720 frames) đối với video nền lặp',
    audio: 'Không có kênh âm thanh (No Audio)',
  },
  mandatoryRules: [
    'Thiết kế nội dung đúng tỉ lệ độ phân giải từng màn hình, không bỏ trống hoặc tự ý cắt bớt vùng hiển thị.',
    'Không thiết kế hình ảnh/video chạy liền mạch xuyên suốt từ MHL lớn xuống MHL nhỏ vì bán kính cong R của hai màn khác nhau sẽ làm lệch đường ghép module.',
    'Bắt buộc tạo 2 nội dung riêng biệt cho MHL lớn (3328 × 768 px) và MHL nhỏ (3328 × 64 px), sau đó ghép dọc thành 1 file tổng duy nhất 3328 × 832 px trước khi gửi.',
    'Tuân thủ Bộ Nhận diện Thương hiệu IUH 2025: không đặt dấu gạch đứng (|) giữa Logo IUH và Biểu trưng kỷ niệm; ưu tiên font SF Pro Display, giữ tỉ lệ gốc logo.',
  ],
} as const;

export function generateLedRefCode(now = new Date()): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `ICC-LED-${yy}${mm}${dd}-${rand}`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '00:00').split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function doLedTimesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  const aS = timeToMinutes(aStart);
  const aE = timeToMinutes(aEnd);
  const bS = timeToMinutes(bStart);
  const bE = timeToMinutes(bEnd);
  return aS < bE && bS < aE;
}
