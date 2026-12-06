import Link from 'next/link';
import '../business/business.css';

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
    <div className="biz-wrap">
      <header className="biz-header biz-header-title-hide">
        <div className="biz-title-group">
          <h1>{teamName}</h1>
        </div>
      </header>

      <section className="biz-panel">
        <div className="biz-panel-top">
          <div className="biz-tabs" role="navigation" aria-label="Điều hướng phân hệ">
            <button type="button" className="biz-tab active">
              Lộ trình {teamName}
            </button>
            <Link href="/admin/schedule/" className="biz-tab" style={{ textDecoration: 'none' }}>
              Nhiếp ảnh Sự kiện
            </Link>
            <Link href="/admin/business/" className="biz-tab" style={{ textDecoration: 'none' }}>
              Sự kiện Doanh nghiệp
            </Link>
            <Link href="/admin/help/" className="biz-tab" style={{ textDecoration: 'none' }}>
              Trung tâm Trợ giúp &rarr;
            </Link>
          </div>

          <div className="biz-stat-strip">
            <div className="biz-stat-pill">
              <span>Trạng thái:</span>
              <strong style={{ color: '#21409a' }}>Đang phát triển</strong>
            </div>
            <div className="biz-stat-pill">
              <span>Mốc dự kiến:</span>
              <strong>Quý 1/2027</strong>
            </div>
          </div>
        </div>

        <div className="biz-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Hero Banner */}
          <div
            style={{
              padding: 18,
              borderRadius: 8,
              border: '1px solid #bfdbfe',
              borderLeft: '4px solid #21409a',
              background: '#f8fafc',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="biz-badge is-info">Giai đoạn 2 · Số hóa Quy trình ICC</span>
              <span className="biz-badge is-gray">{phaseName}</span>
            </div>
            <h2 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 800, color: '#0f172a' }}>
              {heroTitle}
            </h2>
            <p style={{ margin: 0, fontSize: 13.5, color: '#475569', lineHeight: 1.55 }}>
              {heroDesc}
            </p>
          </div>

          {/* Features Grid */}
          <div>
            <h3 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
              Nội dung &amp; Tính năng dự kiến bổ sung
            </h3>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                gap: 12,
              }}
            >
              {features.map((item) => (
                <article
                  key={item.index}
                  style={{
                    padding: 14,
                    borderRadius: 8,
                    border: '1px solid #e2e8f0',
                    background: '#ffffff',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 800, color: '#21409a' }}>
                      Hạng mục {item.index}
                    </span>
                    <span className="biz-badge is-gray">{item.tag}</span>
                  </div>
                  <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                    {item.title}
                  </h4>
                  <p style={{ margin: 0, fontSize: 12.5, color: '#475569', lineHeight: 1.5 }}>
                    {item.desc}
                  </p>
                </article>
              ))}
            </div>
          </div>

          {/* Roadmap */}
          <div
            style={{
              padding: 16,
              borderRadius: 8,
              border: '1px solid #e2e8f0',
              background: '#ffffff',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <h4 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
              Lộ trình Phát triển Hệ sinh thái ICC WorkFlow
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
              <div style={{ padding: 12, borderRadius: 6, border: '1px solid #bbf7d0', background: '#f0fdf4' }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#15803d', textTransform: 'uppercase' }}>
                  Giai đoạn 1 · Hoàn thành
                </div>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a', marginTop: 3 }}>
                  Số hóa Bàn làm việc, Nghiệp vụ DN, LED &amp; Nhiếp ảnh
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: '#475569', lineHeight: 1.45 }}>
                  Đồng bộ lịch công tác, Chrome Extension chống trùng lặp và Trung tâm Báo cáo chuẩn ICC.
                </p>
              </div>
              <div style={{ padding: 12, borderRadius: 6, border: '1px solid #bfdbfe', background: '#eff6ff' }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#21409a', textTransform: 'uppercase' }}>
                  Giai đoạn 2 · Đang triển khai
                </div>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a', marginTop: 3 }}>
                  {phaseName}
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: '#475569', lineHeight: 1.45 }}>
                  Thiết kế cấu trúc dữ liệu, quy trình duyệt sản phẩm và quản lý ca trực / cộng tác viên thực tế.
                </p>
              </div>
              <div style={{ padding: 12, borderRadius: 6, border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                  Giai đoạn 3 · Quý 2/2027
                </div>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a', marginTop: 3 }}>
                  Cổng Tác nghiệp Liên thông Toàn Trung tâm
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: '#475569', lineHeight: 1.45 }}>
                  Đồng bộ 4 tổ tác nghiệp thành một nền tảng điều phối nghiệp vụ truyền thông thống nhất.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
