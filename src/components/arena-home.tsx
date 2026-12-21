"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import LogoutButton from "@/components/logout-button";
import PortalGrid from "@/components/lobby/portal-grid";
import { COMMUNITY_ORDER, COMMUNITY_VISUALS, type CommunitySlug } from "@/lib/communities/registry";

type Lang = "en" | "ar" | "hi";
type LobbyMetrics = { totalMembers:number; onlineNow:number; activeToday:number; activeWeek:number; communities:Record<string,{members:number;activeToday:number;activeWeek:number}> };
type CommunityCard = {
  id: string;
  slug: string;
  name: string;
  isEnabled: boolean;
  gameEnabled: boolean;
  isRegistrationOpen: boolean;
  membershipStatus: string | null;
  hasPlayerProfile: boolean;
};

const copy = {
  en: {
    kicker: "GLOBAL GAMING NETWORK · PUBLIC LOBBY", title: "ENTER THE ARENA.",
    intro: "One player identity. Five independent game worlds. Choose a community and explore its dedicated arena.",
    register: "CREATE PLAYER ID", login: "LOG IN", account: "MY ACCOUNT", choose: "CHOOSE YOUR WORLD",
    chooseDesc: "Every community has its own space. Your account stays with you as you move between worlds.",
    active: "ENTER COMMUNITY", closed: "COMMUNITY TEMPORARILY CLOSED", unavailable: "COMMUNITY UNAVAILABLE",
    portals: "EXPLORE MT ARENA", footer: "Independent platform. Not affiliated with game publishers.",
    lang: "العربية", blog: "COMMUNITY BLOG", channels: "OFFICIAL CHANNELS", studio: "MT STUDIO", arcade: "MT ARCADE",
    playerProfile: "PLAYER PROFILE", waitlist: "WAITLISTED", member: "MEMBER",
  },
  ar: {
    kicker: "شبكة ألعاب عالمية · الردهة الرئيسية", title: "ادخل إلى الساحة.",
    intro: "هوية لاعب واحدة وخمسة عوالم ألعاب مستقلة. اختر مجتمعك واستكشف ساحته الخاصة.",
    register: "إنشاء حساب لاعب", login: "تسجيل الدخول", account: "حسابي", choose: "اختر عالمك",
    chooseDesc: "لكل مجتمع مساحته المستقلة، وترافقك هويتك أثناء التنقل بين العوالم.",
    active: "دخول المجتمع", closed: "المجتمع مغلق مؤقتاً", unavailable: "المجتمع غير متاح",
    portals: "استكشف MT ARENA", footer: "منصة مستقلة وغير تابعة لناشري الألعاب.",
    lang: "हिन्दी", blog: "مدونة المجتمع", channels: "القنوات الرسمية", studio: "MT STUDIO", arcade: "MT ARCADE",
    playerProfile: "ملف اللاعب", waitlist: "قائمة الانتظار", member: "عضو",
  },
  hi: {
    kicker: "वैश्विक गेमिंग नेटवर्क · मुख्य लॉबी", title: "एरीना में प्रवेश करें।",
    intro: "एक खिलाड़ी पहचान और पाँच स्वतंत्र गेमिंग दुनिया। अपना समुदाय चुनें और उसका विशेष एरीना देखें।",
    register: "खिलाड़ी खाता बनाएँ", login: "लॉग इन", account: "मेरा खाता", choose: "अपनी दुनिया चुनें",
    chooseDesc: "हर समुदाय की अपनी जगह है। दुनिया बदलते समय आपकी पहचान आपके साथ रहती है।",
    active: "समुदाय में जाएँ", closed: "समुदाय अस्थायी रूप से बंद है", unavailable: "समुदाय उपलब्ध नहीं है",
    portals: "MT ARENA देखें", footer: "स्वतंत्र प्लेटफ़ॉर्म। गेम प्रकाशकों से संबद्ध नहीं।",
    lang: "English", blog: "COMMUNITY BLOG", channels: "OFFICIAL CHANNELS", studio: "MT STUDIO", arcade: "MT ARCADE",
    playerProfile: "PLAYER PROFILE", waitlist: "WAITLISTED", member: "MEMBER",
  },
} as const;

export default function ArenaHome({ displayName, communities, metrics }: { displayName: string | null; communities: CommunityCard[]; metrics: LobbyMetrics }) {
  const [lang, setLang] = useState<Lang>("en");
  const t = copy[lang];
  const bySlug = useMemo(() => new Map(communities.map((item) => [item.slug, item])), [communities]);

  function cycleLanguage() {
    const next: Lang = lang === "en" ? "ar" : lang === "ar" ? "hi" : "en";
    setLang(next);
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
  }

  return (
    <main className={`arena-site lobby-site ${lang === "ar" ? "arena-rtl" : ""}`} dir={lang === "ar" ? "rtl" : "ltr"}>
      <header className="arena-header">
        <Link href="/" className="arena-brand" aria-label="MT ARENA home">
          <span className="arena-logo">M<span>T</span></span><span><b>MT ARENA</b><small>PLAY · COMPETE · GROW</small></span>
        </Link>
        <nav className="arena-nav" aria-label="Main navigation"><a href="#worlds">◈ {t.choose}</a><a href="#portals">{t.portals}</a></nav>
        <div className="arena-account">
          <button className="language-toggle" onClick={cycleLanguage} aria-label="Switch language">{t.lang}</button>
          {displayName ? <><Link href="/dashboard">{t.account} · {displayName}</Link><LogoutButton lang={lang === "hi" ? "en" : lang} /></> :
            <><Link href="/login">{t.login}</Link><Link className="arena-join" href="/register">{t.register}</Link></>}
        </div>
      </header>

      <section className="arena-hero lobby-hero">
        <div className="arena-gridfx" />
        <div className="arena-copy">
          <small className="arena-kicker">✦ {t.kicker}</small><h1>{t.title}</h1><p>{t.intro}</p>
          <div className="arena-actions">{displayName ? <Link className="gold-button" href="/dashboard">{t.account} ↗</Link> :
            <><Link className="gold-button" href="/register">◈ {t.register}</Link><Link className="purple-button" href="/login">↗ {t.login}</Link></>}</div>
          <div className="arena-proof"><span>01 · ONE PLAYER ID</span><span>05 · GAME WORLDS</span><span>MT · BUILT TO GROW</span></div>
        </div>
        <div className="arena-art" aria-hidden="true"><div className="art-orbit orbit1" /><div className="art-orbit orbit2" /><div className="art-reticle" /><strong>MT</strong><small>FIVE WORLDS / ONE ARENA</small><b>WELCOME TO MT ARENA</b></div>
      </section>

      <section className="arena-section arena-stats lobby-stats" aria-label="MT ARENA activity statistics">
<div className="lobby-stat"><small>PLAYERS</small><strong>{metrics.totalMembers.toLocaleString()}</strong><span>Platform members</span></div>
{metrics.onlineNow > 0 && <div className="lobby-stat"><small>ONLINE NOW</small><strong>{metrics.onlineNow.toLocaleString()}</strong><span>Visible members</span></div>}
<div className="lobby-stat"><small>ACTIVE TODAY</small><strong>{metrics.activeToday.toLocaleString()}</strong><span>UTC day</span></div>
<div className="lobby-stat"><small>ACTIVE 7 DAYS</small><strong>{metrics.activeWeek.toLocaleString()}</strong><span>Rolling window</span></div>
</section>
<section className="arena-section lobby-worlds" id="worlds">
        <header className="section-head"><div><small>01 / GAME WORLDS</small><h2>{t.choose}</h2><p>{t.chooseDesc}</p></div><span>◉ FIVE COMMUNITIES</span></header>
        <div className="games-grid">
          {COMMUNITY_ORDER.map((slug) => {
            const community = bySlug.get(slug);
            const visual = COMMUNITY_VISUALS[slug as CommunitySlug];
            const active = Boolean(community?.isEnabled && community.gameEnabled);
            const exists = Boolean(community);
            const name = community?.name ?? t.unavailable;
            return <div className="game-card-wrap" key={slug}>
              <Link href={`/communities/${slug}`} draggable={false} aria-label={`${name} community`} aria-disabled={!active}
                className={`game-card game-card-${visual.tone} ${active ? "game-enabled" : ""}`}
                data-community-slug={slug} data-community-status={!exists ? "unavailable" : active ? "active" : "closed"}>
                <small>0{visual.order} / GAME WORLD</small><strong>{visual.mark}</strong>
                <div><small>MT ARENA COMMUNITY</small><h3>{name}</h3>
                  <span className="community-member-count" style={{ display: "block", marginBottom: "8px" }}>{(metrics.communities[slug]?.members ?? 0).toLocaleString()} MEMBERS</span><span className={active ? "game-enter" : "game-coming"} style={{ display: "block" }}>{!exists ? t.unavailable : active ? t.active : t.closed} ↗</span>
                </div>
              </Link>
              {displayName && community?.membershipStatus === "ACTIVE" && community.hasPlayerProfile &&
                <Link className="community-player-link" href={`/communities/${slug}/player`}>{t.playerProfile} ↗</Link>}
              {displayName && community?.membershipStatus === "PENDING" &&
                <span className="community-waitlist-status">{t.waitlist}</span>}
            </div>;
          })}
        </div>
      </section>

      <section className="arena-section lobby-portals" id="portals">
        <header className="section-head"><div><small>02 / PLATFORM PORTALS</small><h2>{t.portals}</h2></div></header>
        <PortalGrid lang={lang} />
      </section>
      <footer className="arena-footer">
        <Link href="/" className="arena-brand"><span className="arena-logo">M<span>T</span></span><span><b>MT ARENA</b><small>PLAY · COMPETE · GROW</small></span></Link>
        <small>© MT ARENA · {t.footer}</small>
      </footer>
    </main>
  );
}
