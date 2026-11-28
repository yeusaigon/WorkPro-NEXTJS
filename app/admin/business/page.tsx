import TeamDevPage from '../_components/TeamDevPage';

export const metadata = {
  title: 'Team Sự kiện Doanh nghiệp | ICC WorkFlow',
};

const BUSINESS_FEATURES = [
  {
    index: '01',
    title: 'Hồ sơ Yêu cầu Hợp tác & Thông tin Đầu mối',
    desc: 'Tiếp nhận và quản lý hồ sơ các doanh nghiệp, nhãn hàng liên hệ hợp tác truyền thông: Tên đơn vị, ngành nghề, người đại diện liên hệ, số điện thoại, email và nội dung đề xuất (Ngày hội việc làm, Tài trợ học bổng, Đặt booth giới thiệu sản phẩm).',
    tag: 'Tiếp nhận hồ sơ đối tác',
  },
  {
    index: '02',
    title: 'Bản đồ Mặt bằng & Vị trí Quảng cáo IUH',
    desc: 'Sơ đồ trực quan hệ thống vị trí mặt bằng cho thuê trong khuôn viên trường: Khu vực sân trường trung tâm, Sảnh nhà A, E, H, V, Dãy hành lang thương mại. Quản lý diện tích (m2), kích thước pano/standee/billboard và thời lượng hiển thị màn hình LED.',
    tag: 'Mặt bằng & Vị trí quảng cáo',
  },
  {
    index: '03',
    title: 'Lịch Thuê, Thời lượng & Quản lý Xung đột Lịch',
    desc: 'Bảng theo dõi thời gian triển khai chi tiết: Ngày bắt đầu, ngày kết thúc, khung giờ lắp đặt, tác nghiệp và tháo dỡ. Tự động cảnh báo xung đột lịch giữa các sự kiện lớn của Nhà trường và hoạt động truyền thông của doanh nghiệp bên ngoài.',
    tag: 'Điều phối thời gian & Lịch trình',
  },
  {
    index: '04',
    title: 'Giám sát Tiến độ Triển khai & Nghiệm thu Mặt bằng',
    desc: 'Quy trình kiểm soát 5 bước: Tiếp nhận hồ sơ -> Thẩm định nội dung pano/ấn phẩm quảng cáo -> Bàn giao mặt bằng thi công -> Giám sát tác nghiệp hiện trường -> Nghiệm thu và bàn giao hoàn trả mặt bằng sạch đẹp.',
    tag: 'Giám sát hiện trường & Nghiệm thu',
  },
  {
    index: '05',
    title: 'Quản trị Báo giá, Hợp đồng & Doanh thu Thực tế',
    desc: 'Hệ thống biểu phí thuê mặt bằng chuẩn theo quy chế của ICC IUH. Tự động theo dõi giá trị hợp đồng thương mại, tiến độ thanh toán từng đợt, hóa đơn chứng từ tài chính và báo cáo tổng hợp doanh thu theo tháng/quý cho Nhà trường.',
    tag: 'Báo giá, Hợp đồng & Doanh thu',
  },
];

export default function BusinessPage() {
  return (
    <TeamDevPage
      teamName="Team Sự kiện Doanh nghiệp"
      heroTitle="Phân hệ Quản lý Sự kiện, Mặt bằng & Quảng cáo Doanh nghiệp IUH"
      heroDesc="Phân hệ chuyên biệt của Trung tâm Thông tin - Truyền thông (ICC) phục vụ công tác tiếp nhận, điều phối và giám sát các hoạt động quảng bá thương mại, tổ chức ngày hội việc làm, tài trợ học bổng và khai thác mặt bằng quảng cáo trong khuôn viên Trường Đại học Công nghiệp TP.HCM."
      features={BUSINESS_FEATURES}
      phaseName="Triển khai Phân hệ Team Sự kiện Doanh nghiệp"
    />
  );
}
