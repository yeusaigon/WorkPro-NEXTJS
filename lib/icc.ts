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
    id: 'cong_doan',
    label: 'Công tác Tổ Công đoàn & Đoàn thể',
    shortLabel: 'Công đoàn',
    optgroup: 'Công tác đoàn thể',
    sectionTitle: '5. Công tác Đảng viên & các hoạt động khác',
    order: 7.5,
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
/**
 * BỘ 150+ KỊCH BẢN TỪ KHÓA TỰ ĐỘNG PHÂN LOẠI CÔNG VIỆC CHUẨN ICC - IUH
 * Bao quát toàn diện mọi nhiệm vụ thực tế của Trung tâm Thông tin - Truyền thông (ICC)
 * Trường Đại học Công nghiệp Thành phố Hồ Chí Minh (IUH)
 */
export const ICC_CLASSIFICATION_RULES = [
  // ─── 1. NHÓM 3: TỔ CHỨC SỰ KIỆN TẠI TRƯỜNG & CHỤP HÌNH TỐT NGHIỆP (tot_nghiep) ───
  // Bao gồm các buổi lễ lớn cấp Trường: Lễ tốt nghiệp, Trao bằng, Khai giảng, Kỷ niệm, Khánh thành, Trao tặng xe...
  {
    category: 'tot_nghiep',
    keywords: [
      // Lễ tốt nghiệp & Trao bằng cử nhân/kỹ sư/thạc sĩ/tiến sĩ
      'tốt nghiệp', 'lễ tốt nghiệp', 'trao bằng', 'bế giảng', 'lễ bế giảng', 'nhận bằng tốt nghiệp', 'nhận bằng',
      'cử nhân', 'kỹ sư', 'thạc sĩ', 'tiến sĩ',
      'khoảnh khắc tốt nghiệp', 'khoảnh khắc (vinh danh', 'chụp hình cử nhân', 'chụp hình tốt nghiệp',
      'vinh danh tốt nghiệp', 'thủ khoa tốt nghiệp', 'lễ trao bằng tốt nghiệp',
      // Các buổi lễ lớn, sự kiện truyền thống cấp Trường
      'khai giảng', 'lễ khai giảng', 'năm học mới', 'ngày truyền thống',
      'kỷ niệm thành lập trường', 'kỷ niệm thành lập', '70 năm iuh', 'kỷ niệm 70 năm',
      'ngày nhà giáo', 'ngày nhà giáo việt nam', '20/11', 'tri ân thầy cô', 'tri ân người khai sáng',
      // Khánh thành, Khởi công, Trao tặng xe, Trao tặng công trình của Trường
      'lễ trao tặng xe', 'trao tặng xe', 'ngân hàng agribank', 'agribank', 'tài trợ xe ô tô', 'xe ô tô',
      'khánh thành công trình', 'lễ khánh thành', 'khánh thành', 'công trình thể dục', 'thể dục thể thao sinh viên',
      'khởi công', 'lễ khởi công', 'cất nóc', 'lễ cất nóc', 'lễ công bố', 'lễ ra mắt', 'gắn biển công trình',
      'tiếp nhận tài trợ', 'bàn giao công trình', 'bàn giao xe',
      // Sự kiện sinh viên & Thời trang
      'chấm áo cưới', 'áo cưới', 'khoa may - tt', 'khoa may - thời trang', 'trình diễn thời trang', 'fashion show',
      // Đại hội & Hội nghị lớn cấp Trường
      'hội nghị viên chức', 'hội nghị người lao động', 'đại hội đại biểu', 'đại hội đoàn',
      'đại hội hội sinh viên', 'đại hội công đoàn', 'họp btc', 'ban tổ chức lễ', 'ban tổ chức sự kiện', 'tổng duyệt lễ',
      'backdrop nhà e', 'sảnh nhà h', 'sảnh nhà e', 'sân trường toàn cảnh', 'hội trường a', 'hội trường e',
    ],
  },

  // ─── 2. NHÓM 2: HOẠT ĐỘNG HỖ TRỢ TUYỂN SINH (tuyen_sinh) ───
  {
    category: 'tuyen_sinh',
    keywords: [
      'tuyển sinh', 'tư vấn tuyển sinh', 'ngày hội tuyển sinh', 'open day',
      'hướng nghiệp', 'tư vấn hướng nghiệp', 'thpt tham quan', 'học sinh tham quan',
      'tiếp đoàn thpt', 'đón trường thpt', 'đoàn học sinh', 'học sinh thpt', 'đoàn thpt',
      'cẩm nang tuyển sinh', 'quảng bá tuyển sinh', 'livestream tuyển sinh', 'tư vấn trực tuyến',
      'giới thiệu ngành', 'chương trình đào tạo iuh', 'đề án tuyển sinh', 'xét tuyển',
      'ngày hội việc làm & tuyển sinh', 'ngày hội việc làm', 'job fair', 'phỏng vấn tuyển dụng',
      'kết nối việc làm', 'hướng nghiệp việc làm',
    ],
  },

  // ─── 3. NHÓM 5A: CÔNG TÁC ĐẢNG VIÊN & CHI BỘ (dang_vien) ───
  // Chỉ nhận diện khi thực sự là sự kiện của Đảng / Chi bộ
  {
    category: 'dang_vien',
    keywords: [
      'chi bộ', 'chi bộ 1', 'chi bộ 2', 'chi bộ 3', 'đảng bộ', 'đảng ủy',
      'họp chi bộ', 'sinh hoạt chi bộ', 'kiểm điểm đảng viên', 'báo cáo kiểm điểm cá nhân', 'báo cáo kiểm điểm đảng viên',
      'học tập nghị quyết', 'nghị quyết trung ương', 'kết nạp đảng', 'chuyển đảng chính thức',
      'đánh giá đảng viên', 'phân loại đảng viên', 'hồ sơ đảng viên', 'lý luận chính trị', 'bồi dưỡng lý luận',
      'đảng viên mới', 'công tác đảng', 'đảng phí',
    ],
  },

  // ─── 3B. NHÓM 5A: CÔNG TÁC TỔ CÔNG ĐOÀN & ĐOÀN THỂ (cong_doan) ───
  {
    category: 'cong_doan',
    keywords: [
      'công đoàn', 'tổ công đoàn', 'công đoàn viên', 'đoàn viên công đoàn', 'sinh hoạt công đoàn', 'họp công đoàn', 'họp tổ công đoàn',
      'công đoàn phí', 'đóng phí công đoàn', 'thu phí công đoàn', 'quỹ công đoàn', 'quỹ tương trợ',
      'thăm hỏi ốm đau', 'thăm hỏi thai sản', 'hiếu hỉ', 'trợ cấp khó khăn', 'chúc mừng sinh nhật', 'sinh nhật đoàn viên',
      'ngày 8/3', 'quốc tế phụ nữ', 'ngày 20/10', 'phụ nữ việt nam', 'ngày 20/11', 'ngày nhà giáo',
      'hội thao cbvc', 'hội thao cán bộ', 'giải bóng đá cbvc', 'giải cầu lông cbvc', 'giải bóng bàn cbvc',
      'tết thiếu nhi', '1/6', 'trung thu con em', 'tết trung thu', 'khen thưởng học sinh giỏi',
      'hiến máu tình nguyện', 'hiến máu nhân đạo', 'quỹ vì người nghèo', 'quỹ đền ơn đáp nghĩa', 'cứu trợ bão lũ',
      'đoàn viên ưu tú', 'giới thiệu đoàn viên ưu tú', 'thi đua công đoàn', 'xếp loại tổ công đoàn',
      'văn hóa công sở', 'văn phòng xanh', 'tiết kiệm điện nước',
    ],
  },

  // ─── 4. NHÓM 5B: QUẢN TRỊ THIẾT BỊ, STUDIO & KỸ THUẬT (thiet_bi) ───
  {
    category: 'thiet_bi',
    keywords: [
      'màn hình led', 'màn hình led nhà h', 'màn hình led nhà e', 'led nhà h', 'led nhà e', 'cấu hình thiết bị',
      'bảo trì máy ảnh', 'bảo dưỡng máy ảnh', 'thiết bị media', 'mua sắm thiết bị', 'tài sản năm',
      'phòng studio', 'studio', 'phòng thu', 'phòng thu âm', 'thiết bị esec', 'test cấu hình',
      'thẻ nhớ', 'pin máy ảnh', 'ống kính', 'lens máy ảnh', 'camera', 'micro', 'chân máy', 'tripod', 'gimbal',
      'bảo dưỡng máy tính', 'kiểm kê tài sản', 'thanh lý thiết bị', 'sửa chữa thiết bị', 'hạ tầng kỹ thuật',
    ],
  },

  // ─── 5. NHÓM 4: PHỐI HỢP VỚI CÁC ĐƠN VỊ TRONG TRƯỜNG & ĐỐI TÁC (phoi_hop) ───
  {
    category: 'phoi_hop',
    keywords: [
      'phối hợp', 'hỗ trợ khoa', 'hỗ trợ viện', 'hỗ trợ phòng', 'hỗ trợ trung tâm',
      'viện khoa học công nghệ', 'khoa khoa học sức khoẻ', 'khoa công nghệ thông tin', 'khoa cntt',
      'khoa công nghệ hoá học', 'khoa hoá', 'viện tài chính kế toán', 'khoa công nghệ điện', 'khoa điện',
      'khoa công nghệ động lực', 'khoa động lực', 'viện sinh học', 'khoa luật', 'khoa cơ khí',
      'khoa thương mại du lịch', 'khoa tmdl', 'khoa quản trị kinh doanh', 'khoa qtkd', 'khoa ngoại ngữ',
      'phòng đào tạo', 'phòng ctsv', 'phòng công tác sinh viên', 'phòng qlkh', 'phòng qlcl', 'phòng tchc',
      'đoàn trường', 'hội sinh viên', 'công đoàn trường',
      'đoàn kiểm định', 'kiểm định aun-qa', 'aun-qa', 'kiểm định abet', 'abet', 'kiểm định moet', 'moet', 'đánh giá ngoài',
      'ký kết mou', 'ký kết hợp tác', 'tiếp đoàn doanh nghiệp', 'học bổng doanh nghiệp', 'trao học bổng',
      'hội thảo khoa học', 'tọa đàm khoa học', 'hội nghị khoa học',
      'đơn vị bên ngoài thăm', 'chúc mừng iuh', 'đối tác thăm', 'đoàn quốc tế',
    ],
  },

  // ─── 7. KẾ HOẠCH CÔNG TÁC THÁNG TỚI (ke_hoach) ───
  // Chỉ nhận diện khi là công tác lập kế hoạch / báo cáo tháng
  {
    category: 'ke_hoach',
    keywords: [
      'kế hoạch công tác tháng tới', 'kế hoạch tháng tới', 'kế hoạch công tác tháng',
      'kế hoạch tháng 12', 'kế hoạch tháng 1', 'kế hoạch tháng 2', 'kế hoạch tháng 3',
      'làm báo cáo tháng', 'báo cáo tháng 11 + kế hoạch', 'báo cáo tháng 12 + kế hoạch',
      'dự thảo kế hoạch', 'phương hướng công tác', 'kế hoạch tuần tới',
    ],
  },

  // ─── 6. SÁNG KIẾN & GIẢI PHÁP PHÁT TRIỂN (sang_kien) ───
  {
    category: 'sang_kien',
    keywords: [
      'sáng kiến kinh nghiệm', 'giải pháp cải tiến', 'sáng kiến', 'đề tài sáng kiến',
      'cải tiến quy trình', 'nghiên cứu khoa học', 'đề tài nghiên cứu',
    ],
  },

  // ─── 8. NHÓM 1B: BIÊN TẬP TIN BÀI & WEBSITE (tin_bai) ───
  {
    category: 'tin_bai',
    keywords: [
      'cập nhật tin tức', 'tin tức trên website', 'viết bài', 'tin bài', 'bài viết',
      'website iuh', 'cổng thông tin', 'bản tin nội bộ', 'thông cáo báo chí',
      'bài viết tuyên truyền', 'đưa tin', 'biên tập tin tức', 'duyệt bài', 'đăng bài', 'đăng tin',
      'bài phỏng vấn', 'chuyên mục truyền thông',
    ],
  },

  // ─── 9. NHÓM 1A: CHỤP HÌNH & MEDIA (chup_hinh) ───
  {
    category: 'chup_hinh',
    keywords: [
      'chụp hình', 'chụp ảnh', 'nhiếp ảnh', 'quay phim', 'ghi hình',
      'dựng video', 'recap video', 'clip tuyên truyền', 'trailer', 'teaser',
      'livestream', 'phát sóng trực tiếp', 'thiết kế poster', 'thiết kế banner',
      'thiết kế backdrop', 'standee', 'infographic', 'chọn hình ảnh',
      'chụp đón khách', 'chụp lãnh đạo', 'chụp toàn cảnh', 'bộ ảnh sự kiện',
      'xử lý ảnh', 'retouch', 'flycam', 'media', 'phóng sự ảnh', 'quay talkshow',
    ],
  },

  // ─── 10. NHÓM 5C: HOẠT ĐỘNG KHÁC, ĐƠN VỊ MỚI, HỌC TẬP, NGHỈ LỄ, HỌP (khac) ───
  {
    category: 'khac',
    keywords: [
      'tiếp nhận công việc', 'đơn vị mới', 'nhận việc', 'bàn giao công việc',
      'nhận bàn giao', 'nhận nhiệm vụ', 'họp giao ban', 'điểm danh nhân sự', 'điểm danh',
      'trực văn phòng', 'trực cơ quan', 'nghỉ lễ', 'nghỉ bù', 'ngày văn hóa việt nam', 'nghỉ tết',
      'tham quan học tập', 'dã ngoại', 'đà lạt', 'thể dục thể thao', 'hội thao', 'văn nghệ', 'hiến máu',
    ],
  },
];

/**
 * Tự động nhận diện và phân loại nhóm việc ICC từ tiêu đề/nội dung công việc
 * Quét đối chiếu hơn 150 kịch bản quy tắc tác nghiệp chính xác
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

  // Fallback: việc tin bài website
  if (t.includes('bài') || t.includes('tin tức') || t.includes('website') || t.includes('bản tin')) {
    return 'tin_bai';
  }

  // Fallback: việc chuyên môn media
  if (t.includes('ảnh') || t.includes('hình') || t.includes('video') || t.includes('quay') || t.includes('media')) {
    return 'chup_hinh';
  }

  return 'khac';
}

/**
 * Chuẩn hóa mã nhóm việc ICC (category ID) thông minh:
 * TIÊU ĐỀ (title) LUÔN LÀ NGUỒN SỰ THẬT DUY NHẤT VÀ CHÍNH XÁC NHẤT CỦA CÔNG VIỆC.
 * Quét trực tiếp tiêu đề qua hơn 150 kịch bản từ khóa để phân loại chuẩn xác,
 * tuyệt đối không để chuỗi thô từ bên ngoài (như '5. Công tác Đảng viên...') làm lệch nhóm việc.
 */
export function normalizeICCCategory(rawCategory?: string, title: string = ''): string {
  // 1. ƯU TIÊN SỐ 1: Phân loại trực tiếp từ tiêu đề công việc
  if (title) {
    const detected = detectICCCategory(title);
    if (detected !== 'khac') {
      return detected;
    }
  }

  // 2. Nếu tiêu đề rơi vào nhóm việc thường xuyên / hành chính
  if (title) {
    const t = title.toLowerCase();
    if (
      t.includes('tiếp nhận') ||
      t.includes('đơn vị mới') ||
      t.includes('bàn giao') ||
      t.includes('giao ban') ||
      t.includes('nghỉ lễ') ||
      t.includes('tham quan') ||
      t.includes('điểm danh') ||
      t.includes('trực cơ quan')
    ) {
      return 'khac';
    }
  }

  // 3. Nếu rawCategory là 1 ID chuẩn hợp lệ (do người dùng chủ động chọn trong UI)
  const validIds = new Set(ICC_CATEGORIES.map((c) => c.id));
  if (rawCategory && validIds.has(rawCategory)) {
    return rawCategory;
  }

  // 4. Mặc định là nhóm việc thường xuyên khác
  return 'khac';
}

/**
 * Chuẩn hóa chuỗi tiêu đề để so sánh trùng lặp sự kiện
 */
export function normalizeEventTitle(title: string = ''): string {
  return title
    .toLowerCase()
    .replace(/^(sự kiện|hoạt động|công tác|lịch công tác)\s*[:\-–]\s*/i, '')
    .replace(/\s+/g, ' ')
    .replace(/[\.\,\;\:\-]+$/, '')
    .trim();
}

/**
 * Phân tích chuỗi ngày (hỗ trợ DD/MM/YYYY, DD/MM, YYYY-MM-DD, dải ngày hoặc timestamp) thành số timestamp
 */
export function parseDateToTimestamp(dateStr?: string): number {
  if (!dateStr) return 0;
  let cleanStr = String(dateStr).trim();
  
  // Nếu là dải ngày "13/11/2026 - 16/11/2026", lấy ngày bắt đầu
  if (cleanStr.includes(' - ')) {
    cleanStr = cleanStr.split(' - ')[0].trim();
  } else if (cleanStr.includes(' – ')) {
    cleanStr = cleanStr.split(' – ')[0].trim();
  }

  if (cleanStr.includes('/')) {
    const parts = cleanStr.split('/');
    if (parts.length >= 3) {
      const d = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      let y = parseInt(parts[2], 10);
      if (y < 100) y += 2000;
      return new Date(y, m - 1, d).getTime();
    } else if (parts.length === 2) {
      // Dạng DD/MM (tự động lấy năm hiện tại)
      const d = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      return new Date(new Date().getFullYear(), m - 1, d).getTime();
    }
  }

  // Dạng ISO YYYY-MM-DD
  const d = new Date(cleanStr);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

/**
 * Định dạng ngày dạng DD/MM/YYYY
 */
export function formatTimestampToDMY(ts: number): string {
  const d = new Date(ts);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Định dạng ngày dạng YYYY-MM-DD
 */
export function formatTimestampToYMD(ts: number): string {
  const d = new Date(ts);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${year}-${month}-${day}`;
}

/**
 * Tự động gom các sự kiện cùng nội dung nhưng diễn ra liên tiếp nhiều ngày
 * Ví dụ: "Tham gia hoạt động tham quan học tập cùng Nhà trường" từ ngày 13/11 đến 16/11
 */
export function mergeMultiDayEvents<T extends {
  title: string;
  date?: string;
  startDate?: string;
  endDate?: string;
  time?: string;
  location?: string;
  loc?: string;
  collaborator?: string;
  assignee?: string;
  description?: string;
  category?: string;
}>(events: T[]): T[] {
  if (!events || events.length <= 1) return events;

  // Nhóm các event theo normalized title
  const groups = new Map<string, Array<{ item: T; startTs: number; endTs: number }>>();

  for (const item of events) {
    const normTitle = normalizeEventTitle(item.title);
    if (!normTitle) continue;

    // Xác định timestamp bắt đầu và kết thúc của item
    const rawStart = item.startDate || item.date || item.endDate || '';
    const rawEnd = item.endDate || item.date || item.startDate || '';

    const startTs = parseDateToTimestamp(rawStart);
    const endTs = parseDateToTimestamp(rawEnd) || startTs;

    if (!groups.has(normTitle)) {
      groups.set(normTitle, []);
    }
    groups.get(normTitle)!.push({ item, startTs, endTs });
  }

  const result: T[] = [];
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;

  for (const [, list] of groups.entries()) {
    // Sắp xếp các item của cùng 1 title theo thời gian tăng dần
    list.sort((a, b) => a.startTs - b.startTs);

    let currentBlock = list[0];
    let mergedStartTs = currentBlock.startTs;
    let mergedEndTs = currentBlock.endTs;
    let mergedLoc = currentBlock.item.location || currentBlock.item.loc || '';
    let mergedTime = currentBlock.item.time || 'Cả ngày';

    for (let i = 1; i < list.length; i++) {
      const next = list[i];
      // Nếu sự kiện kế tiếp cách sự kiện hiện tại <= 3 ngày (kể cả thứ 6 đến thứ 2)
      if (next.startTs - mergedEndTs <= 3 * ONE_DAY_MS && next.startTs >= mergedStartTs) {
        mergedEndTs = Math.max(mergedEndTs, next.endTs);
        if (!mergedLoc && (next.item.location || next.item.loc)) {
          mergedLoc = next.item.location || next.item.loc || '';
        }
        if (next.item.time && next.item.time !== 'Cả ngày' && mergedTime === 'Cả ngày') {
          mergedTime = next.item.time;
        }
      } else {
        const isMulti = mergedStartTs !== mergedEndTs;
        const mergedItem: any = {
          ...currentBlock.item,
          startDate: formatTimestampToYMD(mergedStartTs),
          endDate: formatTimestampToYMD(mergedEndTs),
          date: isMulti 
            ? `${formatTimestampToDMY(mergedStartTs)} - ${formatTimestampToDMY(mergedEndTs)}`
            : formatTimestampToDMY(mergedStartTs),
          location: mergedLoc,
          loc: mergedLoc,
          time: mergedTime,
          isMultiDay: isMulti,
        };
        result.push(mergedItem);

        currentBlock = next;
        mergedStartTs = next.startTs;
        mergedEndTs = next.endTs;
        mergedLoc = next.item.location || next.item.loc || '';
        mergedTime = next.item.time || 'Cả ngày';
      }
    }

    const isMulti = mergedStartTs !== mergedEndTs;
    const finalMerged: any = {
      ...currentBlock.item,
      startDate: formatTimestampToYMD(mergedStartTs),
      endDate: formatTimestampToYMD(mergedEndTs),
      date: isMulti 
        ? `${formatTimestampToDMY(mergedStartTs)} - ${formatTimestampToDMY(mergedEndTs)}`
        : formatTimestampToDMY(mergedStartTs),
      location: mergedLoc,
      loc: mergedLoc,
      time: mergedTime,
      isMultiDay: isMulti,
    };
    result.push(finalMerged);
  }

  return result.sort((a, b) => {
    const tsA = parseDateToTimestamp(a.startDate || a.date || a.endDate);
    const tsB = parseDateToTimestamp(b.startDate || b.date || b.endDate);
    return tsA - tsB;
  });
}
