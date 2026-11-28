/**
 * Danh mục chuẩn phân loại công việc theo khuôn Báo cáo tháng ICC - IUH
 * Trung tâm Thông tin - Truyền thông (ICC) - Trường ĐH Công nghiệp TP.HCM
 */

export interface ICCCategory {
  id: string;
  label: string;
  shortLabel: string;
  optgroup: string;
  sectionTitle: string;
  order: number;
}

export const ICC_CATEGORIES: ICCCategory[] = [
  {
    id: 'chup_hinh',
    label: 'Chụp hình sự kiện & đoàn công tác',
    shortLabel: 'Chụp hình',
    optgroup: 'Truyền thông & Media',
    sectionTitle: '1. Hoạt động truyền thông (Chụp hình & Tin bài)',
    order: 1,
  },
  {
    id: 'tin_bai',
    label: 'Bài viết tin tức website trường',
    shortLabel: 'Tin bài',
    optgroup: 'Truyền thông & Media',
    sectionTitle: '1. Hoạt động truyền thông (Chụp hình & Tin bài)',
    order: 2,
  },
  {
    id: 'tuyen_sinh',
    label: 'Hoạt động hỗ trợ tuyển sinh',
    shortLabel: 'Tuyển sinh',
    optgroup: 'Tuyển sinh & Hướng nghiệp',
    sectionTitle: '2. Hoạt động hỗ trợ tuyển sinh',
    order: 3,
  },
  {
    id: 'tot_nghiep',
    label: 'Chụp hình Lễ tốt nghiệp & Sự kiện trường',
    shortLabel: 'Tốt nghiệp & Sự kiện',
    optgroup: 'Sự kiện trường',
    sectionTitle: '3. Tổ chức sự kiện tại trường (Chụp hình tốt nghiệp)',
    order: 4,
  },
  {
    id: 'phoi_hop',
    label: 'Phối hợp với các đơn vị trong trường',
    shortLabel: 'Phối hợp',
    optgroup: 'Phối hợp đơn vị',
    sectionTitle: '4. Hoạt động phối hợp với các đơn vị trong trường',
    order: 5,
  },
  {
    id: 'thiet_bi',
    label: 'Quản trị thiết bị, Studio & Kỹ thuật',
    shortLabel: 'Thiết bị & Studio',
    optgroup: 'Kỹ thuật & Quản trị',
    sectionTitle: '5. Công tác Đảng viên & các hoạt động khác',
    order: 6,
  },
  {
    id: 'dang_vien',
    label: 'Công tác Đảng viên & Chi bộ',
    shortLabel: 'Đảng & Chi bộ',
    optgroup: 'Công tác đoàn thể',
    sectionTitle: '5. Công tác Đảng viên & các hoạt động khác',
    order: 7,
  },
  {
    id: 'sang_kien',
    label: 'Sáng kiến, giải pháp phát triển',
    shortLabel: 'Sáng kiến',
    optgroup: 'Kỹ thuật & Quản trị',
    sectionTitle: '5. Công tác Đảng viên & các hoạt động khác',
    order: 8,
  },
  {
    id: 'ke_hoach',
    label: 'Kế hoạch công tác tháng tới',
    shortLabel: 'Kế hoạch',
    optgroup: 'Kế hoạch & Việc khác',
    sectionTitle: 'Kế hoạch công tác tháng tới',
    order: 9,
  },
  {
    id: 'khac',
    label: 'Công việc thường xuyên khác',
    shortLabel: 'Việc khác',
    optgroup: 'Kế hoạch & Việc khác',
    sectionTitle: '5. Công tác Đảng viên & các hoạt động khác',
    order: 10,
  },
];

export const ICC_DEFAULT_SECTIONS = [
  '1. Hoạt động truyền thông (Chụp hình & Tin bài)',
  '2. Hoạt động hỗ trợ tuyển sinh',
  '3. Tổ chức sự kiện tại trường (Chụp hình tốt nghiệp)',
  '4. Hoạt động phối hợp với các đơn vị trong trường',
  '5. Công tác Đảng viên & các hoạt động khác',
];

export function getICCCategoryLabel(id?: string): string {
  if (!id) return '';
  const item = ICC_CATEGORIES.find((c) => c.id === id);
  return item ? item.label : id;
}

export function getICCCategoryShortLabel(id?: string): string {
  if (!id) return '';
  const item = ICC_CATEGORIES.find((c) => c.id === id);
  return item ? item.shortLabel : id;
}

export function getICCSectionTitle(id?: string): string {
  if (!id) return '1. Hoạt động truyền thông (Chụp hình & Tin bài)';
  const item = ICC_CATEGORIES.find((c) => c.id === id);
  return item ? item.sectionTitle : '1. Hoạt động truyền thông (Chụp hình & Tin bài)';
}

/**
 * BỘ 100+ KỊCH BẢN TỪ KHÓA TỰ ĐỘNG PHÂN LOẠI CÔNG VIỆC CHUẨN ICC - IUH
 * Bao quát toàn diện các nhiệm vụ thực tế của Trung tâm Thông tin - Truyền thông
 */
export const ICC_CLASSIFICATION_RULES = [
  // ─── NHÓM 3: TỔ CHỨC SỰ KIỆN TẠI TRƯỜNG & CHỤP HÌNH TỐT NGHIỆP ───
  {
    category: 'tot_nghiep',
    keywords: [
      'tốt nghiệp', 'lễ tốt nghiệp', 'trao bằng', 'bế giảng', 'nhận bằng tốt nghiệp',
      'khoa may - tt', 'khoa may - thời trang', 'chấm áo cưới', 'áo cưới',
      'khai giảng', 'lễ khai giảng', 'năm học mới',
      'kỷ niệm thành lập trường', '70 năm iuh', 'kỷ niệm 70 năm', 'ngày truyền thống',
      'ngày nhà giáo', 'ngày nhà giáo việt nam', '20/11', 'tri ân thầy cô',
      'họp btc', 'ban tổ chức lễ', 'ban tổ chức sự kiện', 'tổng duyệt lễ',
      'backdrop nhà e', 'sảnh nhà h', 'sân trường toàn cảnh',
      'khoảnh khắc (vinh danh', 'khoảnh khắc tốt nghiệp', 'chụp hình cử nhân',
      'hội nghị viên chức', 'hội nghị người lao động', 'đại hội đoàn',
      'đại hội hội sinh viên', 'đại hội công đoàn',
    ],
  },

  // ─── NHÓM 2: HOẠT ĐỘNG HỖ TRỢ TUYỂN SINH ───
  {
    category: 'tuyen_sinh',
    keywords: [
      'tuyển sinh', 'tư vấn tuyển sinh', 'ngày hội tuyển sinh', 'open day',
      'hướng nghiệp', 'tư vấn hướng nghiệp', 'thpt tham quan', 'học sinh tham quan',
      'tiếp đoàn thpt', 'đón trường thpt', 'đoàn học sinh',
      'cẩm nang tuyển sinh', 'quảng bá tuyển sinh', 'livestream tuyển sinh',
      'giới thiệu ngành', 'chương trình đào tạo iuh', 'đề án tuyển sinh',
      'xét tuyển', 'ngày hội việc làm & tuyển sinh',
    ],
  },

  // ─── KẾ HOẠCH CÔNG TÁC THÁNG TỚI ───
  {
    category: 'ke_hoach',
    keywords: [
      'kế hoạch công tác tháng tới', 'kế hoạch tháng tới', 'kế hoạch công việc tháng',
      'làm báo cáo tháng', 'báo cáo tháng 11 + kế hoạch', 'báo cáo tháng 12 + kế hoạch',
      'dự thảo kế hoạch', 'phương hướng công tác', 'kế hoạch tuần tới',
    ],
  },

  // ─── NHÓM 5A: CÔNG TÁC ĐẢNG VIÊN & CHI BỘ ───
  {
    category: 'dang_vien',
    keywords: [
      'chi bộ', 'chi bộ 1', 'chi bộ 2', 'chi bộ 3', 'đảng viên', 'đảng ủy',
      'họp chi bộ', 'sinh hoạt chi bộ', 'kiểm điểm đảng viên', 'báo cáo kiểm điểm cá nhân',
      'học tập nghị quyết', 'nghị quyết trung ương', 'kết nạp đảng', 'chuyển đảng chính thức',
      'đánh giá đảng viên', 'phân loại đảng viên',
    ],
  },

  // ─── NHÓM 5B: QUẢN TRỊ THIẾT BỊ, STUDIO & KỸ THUẬT ───
  {
    category: 'thiet_bi',
    keywords: [
      'màn hình led', 'màn hình led nhà h', 'màn hình led nhà e', 'cấu hình thiết bị',
      'bảo trì máy ảnh', 'thiết bị media', 'mua sắm thiết bị', 'tài sản năm',
      'studio', 'phòng thu', 'phòng studio', 'thiết bị esec', 'test cấu hình',
      'thẻ nhớ', 'pin máy ảnh', 'ống kính', 'camera', 'micro', 'chân máy',
      'bảo dưỡng máy tính', 'kiểm kê tài sản', 'thanh lý thiết bị',
    ],
  },

  // ─── NHÓM 5C: HOẠT ĐỘNG KHÁC, ĐOÀN THỂ, NGHỈ LỄ, HỌC TẬP ───
  {
    category: 'khac',
    keywords: [
      'nghỉ lễ', 'nghỉ bù', 'ngày văn hóa việt nam', 'nghỉ tết',
      'tham quan học tập', 'dã ngoại', 'đà lạt', 'khánh thành công trình',
      'lễ trao tặng xe', 'ngân hàng agribank', 'tài trợ xe ô tô',
      'thể dục thể thao', 'hội thao', 'văn nghệ', 'hiến máu nhân đạo',
      'trực văn phòng', 'trực cơ quan', 'họp giao ban', 'điểm danh nhân sự',
      'sáng kiến kinh nghiệm', 'giải pháp cải tiến',
    ],
  },

  // ─── NHÓM 4: PHỐI HỢP VỚI CÁC ĐƠN VỊ TRONG TRƯỜNG ───
  {
    category: 'phoi_hop',
    keywords: [
      'phối hợp', 'hỗ trợ khoa', 'hỗ trợ viện', 'hỗ trợ phòng',
      'viện khoa học công nghệ', 'khoa khoa học sức khoẻ', 'khoa công nghệ thông tin',
      'khoa công nghệ hoá học', 'viện tài chính kế toán', 'khoa công nghệ điện',
      'khoa công nghệ động lực', 'viện sinh học', 'khoa luật', 'khoa cơ khí',
      'khoa thương mại du lịch', 'khoa quản trị kinh doanh', 'khoa ngoại ngữ',
      'phòng đào tạo', 'phòng ctsv', 'phòng qlkh', 'phòng qlcl', 'phòng tchc',
      'đoàn trường', 'hội sinh viên', 'công đoàn trường',
      'đoàn kiểm định', 'kiểm định aun-qa', 'kiểm định abet', 'kiểm định moet',
      'ký kết mou', 'ký kết hợp tác', 'tiếp đoàn doanh nghiệp', 'học bổng doanh nghiệp',
      'hội thảo khoa học', 'tọa đàm khoa học', 'hội nghị khoa học',
      'đơn vị bên ngoài thăm', 'chúc mừng iuh', 'đối tác thăm',
    ],
  },

  // ─── NHÓM 1: HOẠT ĐỘNG TRUYỀN THÔNG (CHỤP HÌNH, TIN BÀI, MEDIA, WEBSITE) ───
  {
    category: 'tin_bai',
    keywords: [
      'cập nhật tin tức', 'tin tức trên website', 'viết bài', 'tin bài',
      'website iuh', 'cổng thông tin', 'bản tin nội bộ', 'thông cáo báo chí',
      'bài viết tuyên truyền', 'đưa tin', 'biên tập tin tức', 'duyệt bài',
    ],
  },
  {
    category: 'chup_hinh',
    keywords: [
      'chụp hình', 'chụp ảnh', 'nhiếp ảnh', 'quay phim', 'ghi hình',
      'dựng video', 'recap video', 'clip tuyên truyền', 'trailer', 'teaser',
      'livestream', 'phát sóng trực tiếp', 'thiết kế poster', 'thiết kế banner',
      'thiết kế backdrop', 'standee', 'infographic', 'chọn hình ảnh',
      'chụp đón khách', 'chụp lãnh đạo', 'chụp toàn cảnh', 'bộ ảnh sự kiện',
      'xử lý ảnh', 'retouch', 'flycam', 'media', 'phóng sự ảnh',
    ],
  },
];

/**
 * Tự động nhận diện và phân loại nhóm việc ICC từ tiêu đề/nội dung công việc
 * Quét đối chiếu hơn 100 kịch bản quy tắc tác nghiệp
 */
export function detectICCCategory(title: string = ''): string {
  const t = title.toLowerCase();

  for (const rule of ICC_CLASSIFICATION_RULES) {
    for (const kw of rule.keywords) {
      if (t.includes(kw)) {
        return rule.category;
      }
    }
  }

  // Mặc định việc chuyên môn media nếu có từ liên quan
  if (t.includes('ảnh') || t.includes('hình') || t.includes('video') || t.includes('bài')) {
    return 'chup_hinh';
  }

  return 'khac';
}
