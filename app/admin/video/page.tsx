import TeamDevPage from '../_components/TeamDevPage';

export const metadata = {
  title: 'Đa phương tiện | ICC WorkFlow',
};

const VIDEO_FEATURES = [
  {
    index: '01',
    title: 'Lịch quay & phân công kíp',
    desc: 'Lên lịch quay các sự kiện của trường và phân công người quay phim, flycam, âm thanh.',
    tag: 'Lịch quay',
  },
  {
    index: '02',
    title: 'Theo dõi mượn trả thiết bị',
    desc: 'Ghi nhận nhật ký mượn - trả và tình trạng máy quay, ống kính, flycam, micro, đèn.',
    tag: 'Thiết bị',
  },
  {
    index: '03',
    title: 'Tiến độ dựng hậu kỳ',
    desc: 'Theo dõi các bước dựng phim, chỉnh màu, thu âm cho đến khi duyệt bản phát hành.',
    tag: 'Hậu kỳ',
  },
  {
    index: '04',
    title: 'Lưu trữ tư liệu video',
    desc: 'Phân loại file quay gốc và video hoàn chỉnh theo năm học để dễ tìm lại khi cần.',
    tag: 'Lưu trữ',
  },
  {
    index: '05',
    title: 'Kế hoạch video ngắn',
    desc: 'Theo dõi lịch sản xuất các video ngắn giới thiệu ngành học và hoạt động sinh viên.',
    tag: 'Video ngắn',
  },
];

export default function VideoPage() {
  return (
    <TeamDevPage
      teamName="Đa phương tiện"
      heroTitle="Chức năng đang được chuẩn bị"
      heroDesc="Mục Đa phương tiện sẽ bổ sung quản lý lịch quay, thiết bị và tiến độ dựng video trong thời gian tới."
      features={VIDEO_FEATURES}
      phaseName="Mục Đa phương tiện"
    />
  );
}
