import TeamDevPage from '../_components/TeamDevPage';

export const metadata = {
  title: 'Team Video & Đa phương tiện | ICC WorkFlow',
};

const VIDEO_FEATURES = [
  {
    index: '01',
    title: 'Lịch Sản xuất & Phân bổ Kíp quay',
    desc: 'Điều phối lịch ghi hình các sự kiện quy mô lớn (Khai giảng, Bế giảng, Tọa đàm khoa học); chỉ định cụ thể kíp tác nghiệp gồm Đạo diễn, Quay phim chính, Quay Flycam và Kỹ thuật viên âm thanh.',
    tag: 'Kế hoạch sản xuất',
  },
  {
    index: '02',
    title: 'Kiểm kê & Điều phối Thiết bị Chuyên dụng',
    desc: 'Quản lý nhật ký mượn - trả và kiểm tra tình trạng vận hành của máy quay cinema/mirrorless, ống kính prime/zoom, flycam, gimbal chống rung, micro không dây và hệ thống đèn studio.',
    tag: 'Quản trị tài sản kỹ thuật',
  },
  {
    index: '03',
    title: 'Quy trình Hậu kỳ & Phiên bản Video',
    desc: 'Theo dõi tiến độ từ giai đoạn Dựng thô (Rough Cut), Chỉnh màu điện ảnh (Color Grading), Đồ họa kỹ xảo (Motion Graphics), Thu âm lồng tiếng đến Phê duyệt bản Master 4K cuối cùng.',
    tag: 'Quy trình hậu kỳ',
  },
  {
    index: '04',
    title: 'Kho Lưu trữ Footage & Master (MAM)',
    desc: 'Hệ thống lưu trữ dữ liệu thô (Source Footage) và video thành phẩm phân giải cao phân loại theo năm học, danh mục đề tài, hỗ trợ tìm kiếm nhanh tư liệu lịch sử cho các dịp kỷ niệm lớn.',
    tag: 'Kho tư liệu số',
  },
  {
    index: '05',
    title: 'Kế hoạch Sản xuất Video Ngắn (Shorts/Reels)',
    desc: 'Chuyên trang định hướng các nội dung video ngắn bắt nhịp xu hướng nhằm giới thiệu ngành học, đời sống sinh viên năng động và quảng bá tuyển sinh hiệu quả trên TikTok & Reels.',
    tag: 'Truyền thông số trẻ',
  },
];

export default function VideoPage() {
  return (
    <TeamDevPage
      teamName="Team Video & Đa phương tiện"
      heroTitle="Phân hệ Sản xuất & Hậu kỳ Video Đa phương tiện"
      heroDesc="Phân hệ chuyên biệt phục vụ công tác tổ chức ghi hình, điều phối trang thiết bị kỹ thuật số, quản lý tiến độ hậu kỳ dựng phim chất lượng cao và kho lưu trữ dữ liệu truyền thông số của Nhà trường."
      features={VIDEO_FEATURES}
      phaseName="Triển khai Phân hệ Team Video & Đa phương tiện"
    />
  );
}
