import TeamDevPage from '../_components/TeamDevPage';

export const metadata = {
  title: 'Cộng tác viên | ICC WorkFlow',
};

const CTV_FEATURES = [
  {
    index: '01',
    title: 'Danh sách cộng tác viên sinh viên',
    desc: 'Lưu thông tin thành viên và phân nhóm theo sở trường: chụp ảnh, quay phim, viết bài, dẫn chương trình.',
    tag: 'Danh bạ',
  },
  {
    index: '02',
    title: 'Đăng ký & xếp ca trực sự kiện',
    desc: 'Đối chiếu lịch rảnh của sinh viên với lịch sự kiện để phân ca trực và ghi nhận có mặt.',
    tag: 'Ca trực',
  },
  {
    index: '03',
    title: 'Tổng hợp buổi trực & đề xuất thù lao',
    desc: 'Tổng hợp số buổi trực và sản phẩm đã nộp để làm bảng đề xuất hỗ trợ theo quy định.',
    tag: 'Thù lao',
  },
  {
    index: '04',
    title: 'Ghi nhận điểm rèn luyện & khen thưởng',
    desc: 'Tổng hợp mức độ tham gia cuối học kỳ để xét cộng điểm rèn luyện và đề xuất khen thưởng.',
    tag: 'Đánh giá',
  },
  {
    index: '05',
    title: 'Tài liệu hướng dẫn cho CTV',
    desc: 'Lưu các hướng dẫn tác nghiệp nội bộ, kỹ năng chụp ảnh, quay phim và lịch tập huấn.',
    tag: 'Tài liệu',
  },
];

export default function CollaboratorsPage() {
  return (
    <TeamDevPage
      teamName="Cộng tác viên"
      heroTitle="Chức năng đang được chuẩn bị"
      heroDesc="Mục Cộng tác viên sẽ bổ sung danh bạ thành viên, xếp ca trực và tổng hợp buổi trực trong thời gian tới."
      features={CTV_FEATURES}
      phaseName="Mục Cộng tác viên"
    />
  );
}
