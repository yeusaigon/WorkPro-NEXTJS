'use client';

import '../schedule/schedule.css';

type FeatureItem = {
  index: string;
  title: string;
  desc: string;
  tag: string;
};

type TeamDevPageProps = {
  teamName: string;
  heroTitle: string;
  heroDesc: string;
  features: FeatureItem[];
  phaseName: string;
};

export default function TeamDevPage({
  teamName,
  heroTitle,
  heroDesc,
  features,
  phaseName,
}: TeamDevPageProps) {
  return (
    <section className="sched-container">
      {/* ─── Header ─── */}
      <header className="sched-header">
        <div className="sched-header-title">
          <h1>{teamName}</h1>
        </div>
      </header>

      {/* ─── Giao diện Thông báo & Lộ trình Tính năng ─── */}
      <div className="sched-dev-page">
        {/* Banner thông báo trạng thái */}
        <div className="sched-dev-hero">
          <div className="sched-dev-hero-top">
            <span className="sched-dev-pill-status">
              <span className="sched-dev-pill-dot" />
              Đang phát triển · Lộ trình Quý 1/2027
            </span>
            <span className="sched-dev-pill-phase">Giai đoạn 2: Số hóa Quy trình ICC</span>
          </div>

          <h2 className="sched-dev-hero-title">{heroTitle}</h2>
          <p className="sched-dev-hero-desc">{heroDesc}</p>
        </div>

        {/* Khối gợi ý tính năng tương lai sẽ bổ sung */}
        <div className="sched-dev-section">
          <div className="sched-dev-section-head">
            <h3 className="sched-dev-section-title">Nội dung & Tính năng dự kiến bổ sung</h3>
          </div>

          <div className="sched-dev-features-grid">
            {features.map((item) => (
              <div key={item.index} className="sched-dev-card">
                <div className="sched-dev-card-index">{item.index}</div>
                <h4 className="sched-dev-card-title">{item.title}</h4>
                <p className="sched-dev-card-desc">{item.desc}</p>
                <div className="sched-dev-card-tag">{item.tag}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Lộ trình triển khai 3 mốc */}
        <div className="sched-dev-roadmap-card">
          <h4 className="sched-dev-roadmap-title">Lộ trình Phát triển Hệ sinh thái ICC WorkFlow</h4>
          <div className="sched-dev-roadmap-steps">
            <div className="sched-dev-step done">
              <div className="sched-dev-step-dot" />
              <div className="sched-dev-step-content">
                <span className="sched-dev-step-time">Giai đoạn 1 (Đã hoàn thành)</span>
                <span className="sched-dev-step-name">Số hóa Bàn làm việc & Team Nhiếp ảnh ICC</span>
                <span className="sched-dev-step-desc">Đồng bộ lịch công tác Google Sheet, Dán lịch ICC nhanh, Quản lý tác nghiệp & Báo cáo tháng.</span>
              </div>
            </div>

            <div className="sched-dev-step current">
              <div className="sched-dev-step-dot" />
              <div className="sched-dev-step-content">
                <span className="sched-dev-step-time">Giai đoạn 2 (Quý 1/2027 - Đang phát triển)</span>
                <span className="sched-dev-step-name">{phaseName}</span>
                <span className="sched-dev-step-desc">Thiết kế cấu trúc dữ liệu, xây dựng quy trình duyệt bài và quản lý thiết bị/ca trực thực tế.</span>
              </div>
            </div>

            <div className="sched-dev-step upcoming">
              <div className="sched-dev-step-dot" />
              <div className="sched-dev-step-content">
                <span className="sched-dev-step-time">Giai đoạn 3 (Quý 2/2027)</span>
                <span className="sched-dev-step-name">Tích hợp Toàn diện & Ban hành Cổng Tác nghiệp Nội bộ</span>
                <span className="sched-dev-step-desc">Đồng bộ liên thông 4 tổ tác nghiệp thành một nền tảng điều phối nghiệp vụ truyền thông duy nhất.</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
