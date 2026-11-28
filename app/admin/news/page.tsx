import TeamDevPage from '../_components/TeamDevPage';

export const metadata = {
  title: 'Team Tin tức - Truyền thông | ICC WorkFlow',
};

const NEWS_FEATURES = [
  {
    index: '01',
    title: 'Hộp thư Đề tài & Đặt hàng Tin bài',
    desc: 'Cổng tiếp nhận yêu cầu đưa tin hội thảo khoa học, sự kiện phong trào và thành tựu từ các Khoa/Viện/Phòng ban. Tự động gom nhóm theo mức độ ưu tiên và chuyển giao cho biên tập viên phụ trách.',
    tag: 'Quy trình tiếp nhận đề tài',
  },
  {
    index: '02',
    title: 'Quy trình Biên tập & Duyệt bài 3 bước',
    desc: 'Luồng duyệt chuyên nghiệp: Phóng viên soạn thảo tin nhanh & liên kết ảnh sự kiện từ Team Nhiếp ảnh -> Biên tập viên hiệu đính -> Lãnh đạo ICC phê duyệt xuất bản điện tử.',
    tag: 'Kiểm duyệt nội dung',
  },
  {
    index: '03',
    title: 'Xuất bản Đa kênh (Omnichannel)',
    desc: 'Hỗ trợ định dạng và phát hành tin bài tự động đồng thời lên Cổng thông tin chính thức Trường ĐH Công nghiệp TP.HCM (iuh.edu.vn), Fanpage IUH, Bản tin sinh viên và Zalo OA.',
    tag: 'Đồng bộ truyền thông',
  },
  {
    index: '04',
    title: 'Thư viện Tài liệu Báo chí (Press Kit)',
    desc: 'Kho tài nguyên tập trung chứa bộ nhận diện thương hiệu IUH chuẩn, mẫu thông cáo báo chí, hồ sơ sự kiện và tư liệu phát ngôn dành riêng cho các cơ quan thông tấn báo chí.',
    tag: 'Quan hệ báo chí',
  },
  {
    index: '05',
    title: 'Bảng Chỉ số Tương tác & Độc giả',
    desc: 'Biểu đồ trực quan thống kê lượt đọc, tỷ lệ tương tác, tần suất phủ sóng truyền thông theo từng tháng để tự động tổng hợp vào Báo cáo công tác tháng của ICC.',
    tag: 'Phân tích & Đo lường',
  },
];

export default function NewsPage() {
  return (
    <TeamDevPage
      teamName="Team Tin tức - Truyền thông"
      heroTitle="Phân hệ Tác nghiệp & Quản lý Tin tức Truyền thông IUH"
      heroDesc="Phân hệ được thiết kế nhằm số hóa toàn diện quy trình tiếp nhận đề cương, phân công biên tập viên, kiểm duyệt tin bài và tự động hóa xuất bản đa kênh cho Cổng thông tin IUH (iuh.edu.vn) cùng Bản tin nội bộ ICC."
      features={NEWS_FEATURES}
      phaseName="Triển khai Phân hệ Team Tin tức - Truyền thông"
    />
  );
}
