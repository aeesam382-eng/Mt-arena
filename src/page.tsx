export default function HomePage() {
  return (
    <main className="page-shell">
      <header className="site-header">
        <div className="brand-mark" aria-hidden="true">M</div>
        <div>
          <p className="eyebrow">PLAY • COMPETE • EARN</p>
          <h1>MT ARENA</h1>
        </div>
      </header>
      <section className="hero" aria-labelledby="hero-title">
        <p className="section-kicker">GLOBAL GAMING COMMUNITY</p>
        <h2 id="hero-title">ساحة واحدة، مجتمعات ألعاب متعددة.</h2>
        <p className="hero-copy">
          نبني مساحة تجمع اللاعبين وصنّاع المحتوى والبطولات والمجتمعات،
          بتجربة تبدأ من الهاتف وتتوسع مع نمو المنصة.
        </p>
        <p className="status-note">نسخة التأسيس — قيد التطوير</p>
      </section>
      <footer className="site-footer">
        <span>MT ARENA</span>
        <span>منصة مستقلة — لا تمثل أي ناشر ألعاب</span>
      </footer>
    </main>
  );
}
