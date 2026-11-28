import TeamDevPage from '../_components/TeamDevPage';

export const metadata = {
  title: 'Team Cộng tác viên Media | ICC WorkFlow',
};

const CTV_FEATURES = [
  {
    index: '01',
    title: 'Hồ sơ & Danh bạ Kỹ năng CTV Sinh viên',
    desc: 'Hệ thống quản lý dữ liệu thành viên Câu lạc bộ Truyền thông / CTV ICC, phân loại chuyên môn năng khiếu: Nhiếp ảnh gia, Quay phim, Dựng bài recap, MC dẫn hiện trường, Biên tập viên.',
    tag: 'Quản trị nhân lực',
  },
  {
    index: '02',
    title: 'Phân ca Trực & Đăng ký Tác nghiệp Tự động',
    desc: 'Thuật toán khớp thời gian biểu rảnh của sinh viên với lịch công tác sự kiện thực tế của Trường; hỗ trợ sinh viên nhận ca nhanh và quét mã QR xác nhận có mặt tại hiện trường.',
    tag: 'Điều phối ca trực',
  },
  {
    index: '03',
    title: 'Chấm công Tác nghiệp & Đề xuất Thù lao',
    desc: 'Tự động tổng hợp số buổi trực, số hình ảnh/sản phẩm đã giao nộp; kết xuất bảng đề xuất thanh toán thù lao hỗ trợ học tập theo đúng quy định tài chính của Nhà trường.',
    tag: 'Chấm công & Tài chính',
  },
  {
    index: '04',
    title: 'Tích lũy Điểm Cống hiến & Vinh danh Khen thưởng',
    desc: 'Xếp hạng mức độ cống hiến, cấp giấy chứng nhận CTV xuất sắc phục vụ cộng điểm rèn luyện sinh viên và đề xuất giấy khen của Ban Giám hiệu Nhà trường cuối năm học.',
    tag: 'Đánh giá & Khen thưởng',
  },
  {
    index: '05',
    title: 'Cẩm nang Nghiệp vụ & Khóa Đào tạo Nội bộ',
    desc: 'Trung tâm tài nguyên cung cấp cẩm nang tác nghiệp chuẩn ICC IUH, tài liệu đào tạo kỹ năng chụp ảnh báo chí, quay phim sự kiện và lịch các buổi workshop chuyên đề.',
    tag: 'Đào tạo & Phát triển',
  },
];

export default function CollaboratorsPage() {
  return (
    <TeamDevPage
      teamName="Team Cộng tác viên Media"
      heroTitle="Phân hệ Điều phối & Quản trị Đội ngũ Cộng tác viên Media"
      heroDesc="Phân hệ xây dựng nền tảng gắn kết và điều phối đội ngũ sinh viên cộng tác viên năng khiếu, số hóa quy trình đăng ký ca trực tác nghiệp sự kiện, chấm công tự động và vinh danh khen thưởng định kỳ."
      features={CTV_FEATURES}
      phaseName="Triển khai Phân hệ Quản trị Cộng tác viên Media"
    />
  );
}
