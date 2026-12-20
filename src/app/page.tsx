import Link from "next/link";
import { getCurrentUser } from "@/lib/auth-session";
import LogoutButton from "@/components/logout-button";

export const dynamic = "force-dynamic";

const nav = [
  { href: "#communities", label: "المجتمعات" },
  { href: "#creators", label: "صنّاع المحتوى" },
  { href: "#tournaments", label: "البطولات" },
  { href: "#about", label: "عن المنصة" },
];

const areas = [
  { id: "communities", number: "01", tag: "MULTI-GAME", title: "مجتمعات ألعاب متعددة", body: "هوية MT ID واحدة مع ملف مستقل لكل لعبة، حتى تبقى مجتمعات الألعاب وبياناتها منظمة." },
  { id: "creators", number: "02", tag: "CREATOR HUB", title: "صنّاع المحتوى", body: "مساحة لعرض المبدعين ومحتواهم، مع ترويج خاضع للمراجعة عند تفعيل الخدمة." },
  { id: "tournaments", number: "03", tag: "COMPETE", title: "البطولات والفعاليات", body: "اكتشف الفعاليات والبطولات ونتائجها عند إطلاق وحدات المنافسة." },
];

export default async function HomePage() {
  const user = await getCurrentUser();
  return (
    <main className="site-shell">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="MT ARENA — الرئيسية">
          <span className="brand-symbol" aria-hidden="true">M</span>
          <span className="brand-copy"><strong>MT ARENA</strong><small>PLAY • COMPETE • EARN</small></span>
        </Link>
        <nav className="main-nav" aria-label="التنقل الرئيسي">
          {nav.map((item) => <Link key={item.href} href={item.href}>{item.label}</Link>)}
        </nav>
        <div className="topbar-actions">
          <span className="language-chip" aria-label="اللغة الحالية: العربية">AR</span>
          {user ? (
            <>
              <Link className="account-preview" href="/dashboard">حسابي · {user.displayName}</Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link className="account-preview" href="/login">تسجيل الدخول</Link>
              <Link className="account-preview" href="/register">إنشاء حساب لاعب</Link>
            </>
          )}
        </div>
      </header>

      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-content">
          <p className="eyebrow"><span className="eyebrow-dot" />GLOBAL GAMING COMMUNITY</p>
          <h1 id="hero-title">عالمك للألعاب.<span> منافستك تبدأ هنا.</span></h1>
          <p className="hero-description">
            مجتمع واحد يجمع اللاعبين وصنّاع المحتوى والبطولات، بهوية واحدة وتجارب متعددة الألعاب — من الهاتف إلى العالم.
          </p>
          <div className="hero-actions">
            <Link className="button button-primary" href="#communities">اكتشف المنصة <span aria-hidden="true">←</span></Link>
            {user
              ? <Link className="button button-secondary" href="/dashboard">حسابي · {user.displayName}</Link>
              : <><Link className="button button-secondary" href="/login">تسجيل الدخول</Link><Link className="button button-secondary" href="/register">إنشاء حساب لاعب</Link></>}
          </div>
        </div>
        <aside className="hero-panel" aria-label="هوية MT ARENA">
          <div className="panel-orbit orbit-one" /><div className="panel-orbit orbit-two" />
          <div className="panel-mark">M</div>
          <div className="panel-caption"><span>MT ARENA</span><small>ONE ID. MANY GAME WORLDS.</small></div>
          <div className="panel-index">MT / 001</div>
        </aside>
      </section>

      <section className="trust-strip" aria-label="مبادئ المنصة">
        <div><strong>01</strong><span>هوية واحدة</span></div>
        <div><strong>02</strong><span>مجتمعات متعددة</span></div>
        <div><strong>03</strong><span>منافسة عادلة</span></div>
        <div><strong>04</strong><span>نمو تدريجي وآمن</span></div>
      </section>

      <section className="areas-section" id="about">
        <div className="section-heading">
          <div><p className="eyebrow">THE MT ARENA EXPERIENCE</p><h2>أكثر من مجرد بطولات</h2></div>
          <p>نبني أساساً قابلاً للتوسع؛ تُفتح كل تجربة بعد اكتمال تطويرها ومراجعتها وتشغيلها.</p>
        </div>
        <div className="areas-grid">
          {areas.map((area) => (
            <article className="area-card" id={area.id} key={area.id}>
              <div className="card-topline"><span>{area.number}</span><span className="card-tag">{area.tag}</span></div>
              <h3>{area.title}</h3><p>{area.body}</p>
              <span className="card-status">قيد التجهيز</span>
            </article>
          ))}
        </div>
      </section>

      <footer className="footer">
        <Link className="footer-brand" href="/">MT ARENA</Link>
        <span>PLAY • COMPETE • EARN</span>
        <small>منصة مستقلة — لا تمثل أي ناشر أو مطوّر ألعاب.</small>
      </footer>
    </main>
  );
}
