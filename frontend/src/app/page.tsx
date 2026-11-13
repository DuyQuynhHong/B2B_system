const features = [
  ['Đơn hàng tập trung', 'Theo dõi toàn bộ vòng đời đơn hàng trên một luồng thống nhất.'],
  ['Đối tác minh bạch', 'Quản lý hồ sơ, giao dịch và trạng thái hợp tác của từng đối tác.'],
  ['Dữ liệu tức thời', 'Nắm bắt hiệu suất kinh doanh với dữ liệu cập nhật liên tục.'],
];

export default function Home() {
  return (
    <main>
      <nav className="navigation" aria-label="Điều hướng chính">
        <a className="brand" href="#top" aria-label="B2B System - Trang chủ">
          <span className="brandMark">B</span>
          B2B System
        </a>
        <a className="navAction" href="#features">
          Khám phá nền tảng
        </a>
      </nav>

      <section id="top" className="hero">
        <div className="heroContent">
          <p className="eyebrow">Nền tảng vận hành B2B</p>
          <h1>Kết nối đối tác. Tăng tốc kinh doanh.</h1>
          <p className="heroDescription">
            Một không gian làm việc thống nhất giúp doanh nghiệp quản lý đối tác, đơn hàng và dữ
            liệu vận hành hiệu quả hơn.
          </p>
          <a className="primaryAction" href="#features">
            Bắt đầu khám phá <span aria-hidden="true">→</span>
          </a>
        </div>

        <div className="heroVisual" aria-hidden="true">
          <div className="visualGlow" />
          <div className="dashboardCard">
            <div className="cardHeader">
              <span />
              <span />
              <span />
            </div>
            <div className="cardBody">
              <div className="metric">
                <span>Hiệu suất tháng này</span>
                <strong>+24.8%</strong>
              </div>
              <div className="chart">
                {[38, 54, 43, 67, 58, 83, 76, 94].map((height, index) => (
                  <span key={index} style={{ height: `${height}%` }} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="features">
        <div className="sectionHeading">
          <p className="eyebrow">Sẵn sàng để phát triển</p>
          <h2>Nền móng cho quy trình kinh doanh hiện đại</h2>
        </div>
        <div className="featureGrid">
          {features.map(([title, description], index) => (
            <article className="featureCard" key={title}>
              <span className="featureNumber">0{index + 1}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
