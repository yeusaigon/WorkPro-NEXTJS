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
  screenName: 'Màn hình LED khu vực Nhà H (Phòng Truyền thống)',
  combinedWidth: 3328,
  combinedHeight: 832,
  combinedNotationDocx: '832 × 3328 px (Cao × Rộng)',
  combinedNotationVideo: '3328 × 832 px (Rộng × Cao · Tỉ lệ 4:1)',
  topScreen: {
    label: 'MHL lớn (trên vòm sảnh)',
    width: 3328,
    height: 768,
    ratio: '13:3 (~4.33:1 · 92,3% chiều cao)',
    note: 'Tọa độ dọc Y: 0 – 768 px · Vùng trình chiếu đồ họa, tiêu đề và hình ảnh chính',
  },
  aluGap: {
    label: 'Khe Alu ngăn cách cong',
    note: 'Ranh giới cơ khí tách 2 cụm LED có bán kính cong R khác nhau, không hiển thị điểm ảnh.',
  },
  bottomScreen: {
    label: 'MHL nhỏ (dải chữ chạy ngay trên cửa Phòng Truyền thống)',
    width: 3328,
    height: 64,
    ratio: '52:1 (7,7% chiều cao)',
    note: 'Tọa độ dọc Y: 769 – 832 px · Dải rất hẹp (bằng 1/12 màn trên), chỉ nên chạy 1 dòng slogan/tiêu đề ngắn',
  },
  workflowRoles: {
    targetUsers: 'Các Khoa, Viện, Phòng/Ban, Trung tâm và tổ chức trực thuộc Trường',
    unitResponsibility:
      'Khoa / Viện / Đơn vị đăng ký chủ động tự thiết kế nội dung đúng quy chuẩn 3328 × 832 px (tách 2 vùng trên/dưới), kiểm tra kích thước tệp trước khi nộp link Google Drive.',
    iccResponsibility:
      'Trung tâm Thông tin - Truyền thông (ICC) tiếp nhận đăng ký, rà soát kỹ thuật & thẩm định nội dung, phê duyệt lịch phát và trực tiếp vận hành trình chiếu tại Màn hình LED khu vực Nhà H (Phòng Truyền thống).',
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
    'Màn hình lắp uốn cong trên cao trước cửa Phòng Truyền thống: bố trí chữ và logo chính tập trung ở khoảng giữa, kích thước lớn và tương phản cao để nhìn rõ từ sảnh bên dưới; tránh đặt chữ nhỏ quá sát mép trái/phải.',
    'Không thiết kế hình ảnh/video chạy nối liền xuyên suốt từ MHL lớn xuống MHL nhỏ vì giữa hai màn có thanh Alu và bán kính cong R khác nhau làm lệch đường ghép.',
    'Tạo riêng 2 bố cục độc lập: MHL lớn (3328 × 768 px ở nửa trên) và dải MHL nhỏ (3328 × 64 px rất mảnh ở dưới — chỉ phù hợp 1 dòng chữ/slogan ngắn), sau đó ghép dọc thành 01 file tổng 3328 × 832 px trước khi gửi.',
    'Tuân thủ Bộ Nhận diện Thương hiệu IUH 2025: không đặt dấu gạch đứng (|) giữa Logo IUH và Biểu trưng kỷ niệm; ưu tiên font SF Pro Display, giữ đúng tỉ lệ logo.',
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

export function calcLedDurationMinutes(timeStart: string, timeEnd: string): number {
  const diff = timeToMinutes(timeEnd) - timeToMinutes(timeStart);
  if (!Number.isFinite(diff) || diff <= 0) return 0;
  return diff;
}
