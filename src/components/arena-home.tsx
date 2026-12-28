"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import LogoutButton from "@/components/logout-button";
import PortalGrid from "@/components/lobby/portal-grid";
import { useLanguage } from "@/components/i18n/language-provider";
import { COMMUNITY_ORDER, COMMUNITY_VISUALS, type CommunitySlug } from "@/lib/communities/registry";
import type { Language } from "@/lib/i18n";
import type { LobbyMetrics } from "@/lib/community-metrics";
type CommunityCard = { id:string; slug:string; name:string; isEnabled:boolean; gameEnabled:boolean; isRegistrationOpen:boolean; membershipStatus:string|null; hasPlayerProfile:boolean };

const copy: Record<Language, Record<string,string>> = {
 en: {kicker:"GLOBAL GAMING NETWORK · PUBLIC LOBBY",titleLead:"ENTER THE",titleGold:"ARENA",intro:"One player identity. Six independent game worlds. Choose a community and explore its dedicated arena.",register:"CREATE PLAYER ID",login:"LOG IN",account:"MY ACCOUNT",choose:"CHOOSE YOUR WORLD",chooseDesc:"Every community has its own space. Your account stays with you as you move between worlds.",active:"ENTER COMMUNITY",closed:"COMMUNITY TEMPORARILY CLOSED",unavailable:"COMMUNITY UNAVAILABLE",portals:"EXPLORE MT ARENA",footer:"Independent platform. Not affiliated with game publishers.",waitlist:"WAITLISTED",members:"MEMBERS",players:"PLAYERS",platformMembers:"Platform members",online:"ONLINE NOW",visible:"Visible members",today:"ACTIVE TODAY",utc:"UTC day",week:"ACTIVE 7 DAYS",rolling:"Rolling window",worlds:"GAME WORLDS",six:"SIX COMMUNITIES",portalLabel:"PLATFORM PORTALS",brandHomeAria:"MT ARENA home",brandTagline:"PLAY · COMPETE · GROW",tournamentsLink:"TOURNAMENTS",mainNavigationAria:"Main navigation",proofOnePlayerId:"ONE PLAYER ID",proofGameWorlds:"GAME WORLDS",proofBuiltToGrow:"BUILT TO GROW",artSixWorldsOneArena:"SIX WORLDS / ONE ARENA",artWelcome:"WELCOME TO MT ARENA",statsAria:"MT ARENA activity statistics",communityAriaSuffix:"community",worldsSectionPrefix:"01 /",portalsSectionPrefix:"02 /",cardWorldLabel:" / GAME WORLD",cardCommunityLabel:"MT ARENA COMMUNITY",copyrightBrand:"© MT ARENA"},
 ar: {kicker:"شبكة ألعاب عالمية · الردهة الرئيسية",titleLead:"ادخل إلى",titleGold:"الساحة.",intro:"هوية لاعب واحدة وستة عوالم ألعاب مستقلة. اختر مجتمعك واستكشف ساحته الخاصة.",register:"إنشاء حساب لاعب",login:"تسجيل الدخول",account:"حسابي",choose:"اختر عالمك",chooseDesc:"لكل مجتمع مساحته المستقلة، وترافقك هويتك أثناء التنقل بين العوالم.",active:"دخول المجتمع",closed:"المجتمع مغلق مؤقتاً",unavailable:"المجتمع غير متاح",portals:"استكشف MT ARENA",footer:"منصة مستقلة وغير تابعة لناشري الألعاب.",waitlist:"قائمة الانتظار",members:"عضو",players:"اللاعبون",platformMembers:"أعضاء المنصة",online:"متصل الآن",visible:"الأعضاء الظاهرون",today:"نشط اليوم",utc:"يوم UTC",week:"نشط خلال 7 أيام",rolling:"آخر 7 أيام",worlds:"عوالم الألعاب",six:"ستة مجتمعات",portalLabel:"بوابات المنصة",brandHomeAria:"الصفحة الرئيسية لـ MT ARENA",brandTagline:"العب · تنافس · تطوّر",tournamentsLink:"البطولات",mainNavigationAria:"التنقل الرئيسي",proofOnePlayerId:"هوية لاعب واحدة",proofGameWorlds:"عوالم الألعاب",proofBuiltToGrow:"صُممت للنمو",artSixWorldsOneArena:"ستة عوالم / ساحة واحدة",artWelcome:"مرحباً بك في MT ARENA",statsAria:"إحصائيات نشاط MT ARENA",communityAriaSuffix:"مجتمع",worldsSectionPrefix:"01 /",portalsSectionPrefix:"02 /",cardWorldLabel:" / عالم ألعاب",cardCommunityLabel:"مجتمع MT ARENA",copyrightBrand:"© MT ARENA"},
 hi: {kicker:"वैश्विक गेमिंग नेटवर्क · मुख्य लॉबी",titleLead:"एरीना में",titleGold:"प्रवेश करें।",intro:"एक खिलाड़ी पहचान और छह स्वतंत्र गेमिंग दुनिया। अपना समुदाय चुनें और उसका विशेष एरीना देखें।",register:"खिलाड़ी खाता बनाएँ",login:"लॉग इन",account:"मेरा खाता",choose:"अपनी दुनिया चुनें",chooseDesc:"हर समुदाय की अपनी जगह है। दुनिया बदलते समय आपकी पहचान आपके साथ रहती है।",active:"समुदाय में जाएँ",closed:"समुदाय अस्थायी रूप से बंद है",unavailable:"समुदाय उपलब्ध नहीं है",portals:"MT ARENA देखें",footer:"स्वतंत्र प्लेटफ़ॉर्म। गेम प्रकाशकों से संबद्ध नहीं।",waitlist:"प्रतीक्षा सूची",members:"सदस्य",players:"खिलाड़ी",platformMembers:"प्लेटफ़ॉर्म सदस्य",online:"अभी ऑनलाइन",visible:"दिखने वाले सदस्य",today:"आज सक्रिय",utc:"UTC दिन",week:"7 दिन सक्रिय",rolling:"पिछले 7 दिन",worlds:"गेम की दुनिया",six:"छह समुदाय",portalLabel:"प्लेटफ़ॉर्म पोर्टल",brandHomeAria:"MT ARENA का होम पेज",brandTagline:"खेलें · मुकाबला करें · आगे बढ़ें",tournamentsLink:"टूर्नामेंट",mainNavigationAria:"मुख्य नेविगेशन",proofOnePlayerId:"एक खिलाड़ी पहचान",proofGameWorlds:"गेम की दुनिया",proofBuiltToGrow:"विकास के लिए बना",artSixWorldsOneArena:"छह दुनिया / एक एरीना",artWelcome:"MT ARENA में आपका स्वागत है",statsAria:"MT ARENA गतिविधि आँकड़े",communityAriaSuffix:"समुदाय",worldsSectionPrefix:"01 /",portalsSectionPrefix:"02 /",cardWorldLabel:" / गेम दुनिया",cardCommunityLabel:"MT ARENA समुदाय",copyrightBrand:"© MT ARENA"},
 pt: {kicker:"REDE GLOBAL DE JOGOS · LOBBY PÚBLICO",titleLead:"ENTRE NA",titleGold:"ARENA",intro:"Uma identidade de jogador. Seis mundos de jogos independentes. Escolha uma comunidade e explore sua arena.",register:"CRIAR ID DE JOGADOR",login:"ENTRAR",account:"MINHA CONTA",choose:"ESCOLHA SEU MUNDO",chooseDesc:"Cada comunidade tem seu próprio espaço. Sua conta acompanha você entre os mundos.",active:"ENTRAR NA COMUNIDADE",closed:"COMUNIDADE TEMPORARIAMENTE FECHADA",unavailable:"COMUNIDADE INDISPONÍVEL",portals:"EXPLORAR MT ARENA",footer:"Plataforma independente. Sem afiliação com editoras de jogos.",waitlist:"LISTA DE ESPERA",members:"MEMBROS",players:"JOGADORES",platformMembers:"Membros da plataforma",online:"ONLINE AGORA",visible:"Membros visíveis",today:"ATIVOS HOJE",utc:"Dia UTC",week:"ATIVOS EM 7 DIAS",rolling:"Período móvel",worlds:"MUNDOS DE JOGO",six:"SEIS COMUNIDADES",portalLabel:"PORTAIS DA PLATAFORMA",brandHomeAria:"Página inicial da MT ARENA",brandTagline:"JOGUE · COMPITA · EVOLUA",tournamentsLink:"TORNEIOS",mainNavigationAria:"Navegação principal",proofOnePlayerId:"UMA IDENTIDADE DE JOGADOR",proofGameWorlds:"MUNDOS DE JOGO",proofBuiltToGrow:"FEITA PARA CRESCER",artSixWorldsOneArena:"SEIS MUNDOS / UMA ARENA",artWelcome:"BEM-VINDO À MT ARENA",statsAria:"Estatísticas de atividade da MT ARENA",communityAriaSuffix:"comunidade",worldsSectionPrefix:"01 /",portalsSectionPrefix:"02 /",cardWorldLabel:" / MUNDO DE JOGO",cardCommunityLabel:"COMUNIDADE MT ARENA",copyrightBrand:"© MT ARENA"},
 de: {kicker:"GLOBALES GAMING-NETZWERK · ÖFFENTLICHE LOBBY",titleLead:"BETRITT DIE",titleGold:"ARENA",intro:"Eine Spieleridentität. Sechs unabhängige Spielwelten. Wähle eine Community und entdecke ihre eigene Arena.",register:"SPIELER-ID ERSTELLEN",login:"ANMELDEN",account:"MEIN KONTO",choose:"WÄHLE DEINE WELT",chooseDesc:"Jede Community hat ihren eigenen Bereich. Dein Konto begleitet dich durch alle Welten.",active:"COMMUNITY BETRETEN",closed:"COMMUNITY VORÜBERGEHEND GESCHLOSSEN",unavailable:"COMMUNITY NICHT VERFÜGBAR",portals:"MT ARENA ENTDECKEN",footer:"Unabhängige Plattform. Nicht mit Spieleherstellern verbunden.",waitlist:"WARTELISTE",members:"MITGLIEDER",players:"SPIELER",platformMembers:"Plattformmitglieder",online:"JETZT ONLINE",visible:"Sichtbare Mitglieder",today:"HEUTE AKTIV",utc:"UTC-Tag",week:"7 TAGE AKTIV",rolling:"Rollierender Zeitraum",worlds:"SPIELWELTEN",six:"SECHS COMMUNITIES",portalLabel:"PLATTFORM-PORTALE",brandHomeAria:"MT ARENA Startseite",brandTagline:"SPIELEN · ANTRETEN · WACHSEN",tournamentsLink:"TURNIERE",mainNavigationAria:"Hauptnavigation",proofOnePlayerId:"EINE SPIELERIDENTITÄT",proofGameWorlds:"SPIELWELTEN",proofBuiltToGrow:"FÜR WACHSTUM ENTWICKELT",artSixWorldsOneArena:"SECHS WELTEN / EINE ARENA",artWelcome:"WILLKOMMEN BEI MT ARENA",statsAria:"MT ARENA Aktivitätsstatistiken",communityAriaSuffix:"Community",worldsSectionPrefix:"01 /",portalsSectionPrefix:"02 /",cardWorldLabel:" / SPIELWELT",cardCommunityLabel:"MT ARENA COMMUNITY",copyrightBrand:"© MT ARENA"}
};

const communityCardCopy: Record<Language, {members:string;playNow:string;member:string;onlineNow:string;activeToday:string;community:string;beta:string;characters:string;maps:string;season:string;tournaments:string;sensitivity:string;giveaways:string;blog:string;rankings:string;events:string;quests:string;sections:string;mtOriginal:string;joinWaitlist:string;enterCommunity:string}> = {
en:{members:"members",playNow:"Play Now",member:"member",onlineNow:"online now",activeToday:"active today",community:"MT ARENA COMMUNITY",beta:"BETA",characters:"Characters",maps:"Maps",season:"Season",tournaments:"Tournaments",sensitivity:"Sensitivity",giveaways:"Giveaways",blog:"Blog",rankings:"Rankings",events:"Events",quests:"Quests",sections:"Sections",mtOriginal:"MT ORIGINAL",joinWaitlist:"JOIN WAITLIST",enterCommunity:"ENTER COMMUNITY"},
ar:{members:"أعضاء",playNow:"العب الآن",member:"عضو",onlineNow:"متصل الآن",activeToday:"نشط اليوم",community:"المجتمع",beta:"بيتا",characters:"الشخصيات",maps:"الخرائط",season:"الموسم",tournaments:"البطولات",sensitivity:"الحساسية",giveaways:"الهدايا",blog:"المدونة",rankings:"التصنيفات",events:"الفعاليات",quests:"المهام",sections:"الأقسام",mtOriginal:"إصدار MT الأصلي",joinWaitlist:"انضم لقائمة الانتظار",enterCommunity:"دخول المجتمع"},
hi:{members:"सदस्य",playNow:"अभी खेलें",member:"सदस्य",onlineNow:"अभी ऑनलाइन",activeToday:"आज सक्रिय",community:"समुदाय",beta:"बीटा",characters:"किरदार",maps:"मैप",season:"सीज़न",tournaments:"टूर्नामेंट",sensitivity:"सेंसिटिविटी",giveaways:"गिवअवे",blog:"ब्लॉग",rankings:"रैंकिंग",events:"इवेंट",quests:"क्वेस्ट",sections:"सेक्शन",mtOriginal:"MT ORIGINAL",joinWaitlist:"JOIN WAITLIST",enterCommunity:"ENTER COMMUNITY"},
pt:{members:"membros",playNow:"Jogar agora",member:"membro",onlineNow:"online agora",activeToday:"ativos hoje",community:"COMUNIDADE",beta:"BETA",characters:"Personagens",maps:"Mapas",season:"Temporada",tournaments:"Torneios",sensitivity:"Sensibilidade",giveaways:"Sorteios",blog:"Blog",rankings:"Classificações",events:"Eventos",quests:"Missões",sections:"Seções",mtOriginal:"MT ORIGINAL",joinWaitlist:"ENTRAR NA LISTA",enterCommunity:"ENTRAR NA COMUNIDADE"},
de:{members:"Mitglieder",playNow:"Jetzt spielen",member:"Mitglied",onlineNow:"jetzt online",activeToday:"heute aktiv",community:"COMMUNITY",beta:"BETA",characters:"Charaktere",maps:"Karten",season:"Saison",tournaments:"Turniere",sensitivity:"Empfindlichkeit",giveaways:"Gewinnspiele",blog:"Blog",rankings:"Rangliste",events:"Events",quests:"Quests",sections:"Bereiche",mtOriginal:"MT ORIGINAL",joinWaitlist:"WARTELISTE BEITRETEN",enterCommunity:"COMMUNITY BETRETEN"}
};
const communityFeatures: Record<string,{key:"sections";icon:"sections"}[]> = {
 "reflex-mobile":[{key:"sections",icon:"sections"}],
 "pubg-mobile":[{key:"sections",icon:"sections"}],
 "free-fire":[{key:"sections",icon:"sections"}],
 "call-of-duty-mobile":[{key:"sections",icon:"sections"}],
 fortnite:[{key:"sections",icon:"sections"}],
 roblox:[{key:"sections",icon:"sections"}]
};

export default function ArenaHome({displayName,communities,metrics}:{displayName:string|null;communities:CommunityCard[];metrics:LobbyMetrics}) {
 const {language}=useLanguage(); const t=copy[language]; const router=useRouter();
 const bySlug=useMemo(()=>new Map(communities.map(item=>[item.slug,item])),[communities]);
 return <main className={`arena-site lobby-site ${language==="ar"?"arena-rtl":""}`} dir={language==="ar"?"rtl":"ltr"}>
  <header className="arena-header">
   <Link href="/" className="arena-brand arena-header-brand" aria-label={t.brandHomeAria}><img src="/images/mt-arena-logo.png" alt="" aria-hidden="true" /><span><b>MT ARENA</b><small>{t.brandTagline}</small></span></Link>
   <nav className="arena-nav" aria-label={t.mainNavigationAria}><a href="#worlds">◈ {t.choose}</a><a href="#portals">{t.portals}</a><Link href="/tournaments">{t.tournamentsLink}</Link></nav>
   <div className="arena-account">{displayName?<><Link href="/dashboard">{t.account} · {displayName}</Link><LogoutButton/></>:<><Link className="arena-login" href="/login">{t.login}</Link><Link className="arena-join" href="/register">{t.register}</Link></>}</div>
  </header>
  <section className="arena-hero lobby-hero"><div className="arena-copy"><small className="arena-kicker">✦ {t.kicker}</small><h1><span className="hero-title-line hero-title-white">{t.titleLead}</span><span className="hero-title-line hero-title-gold">{t.titleGold}</span></h1><p>{t.intro}</p><div className="arena-actions">{displayName?<Link className="gold-button" href="/dashboard">{t.account} ↗</Link>:<><Link className="gold-button create-player-button" href="/register">◈ {t.register}</Link><Link className="purple-button login-button" href="/login">↗ {t.login}</Link></>}</div><div className="arena-proof"><span>01 · {t.proofOnePlayerId}</span><span>06 · {t.proofGameWorlds}</span><span>MT · {t.proofBuiltToGrow}</span></div></div></section>
  <section className="arena-section arena-stats lobby-stats" aria-label={t.statsAria}><div className="lobby-stat"><small>{t.players}</small><strong>{metrics.totalMembers.toLocaleString(language)}</strong><span>{t.platformMembers}</span></div>{metrics.onlineNow>0&&<div className="lobby-stat"><small>{t.online}</small><strong>{metrics.onlineNow.toLocaleString(language)}</strong><span>{t.visible}</span></div>}<div className="lobby-stat"><small>{t.today}</small><strong>{metrics.activeToday.toLocaleString(language)}</strong><span>{t.utc}</span></div><div className="lobby-stat"><small>{t.week}</small><strong>{metrics.activeWeek.toLocaleString(language)}</strong><span>{t.rolling}</span></div></section>
  <section className="arena-section lobby-worlds" id="worlds"><header className="section-head"><div><small>{t.worldsSectionPrefix} {t.worlds}</small><h2>{t.choose}</h2><p>{t.chooseDesc}</p></div><span>◉ {t.six}</span></header>
   <div className="games-grid community-games-grid">{COMMUNITY_ORDER.map(slug=>{
    const community=bySlug.get(slug);
    const visual=COMMUNITY_VISUALS[slug as CommunitySlug];
    const active=Boolean(community?.isEnabled&&community.gameEnabled);
    const exists=Boolean(community);
    const name=community?.name??visual.fallbackName;
    const metric=metrics.communities[slug];
    const labels=communityCardCopy[language];
    const features=communityFeatures[slug]??[];
    const [nameLead,...nameTail]=name.split(/\s+/);
    const nameRest=nameTail.join(" ");
    return <div className="game-card-wrap" key={slug}>
     <article className={`game-card community-card game-card-${visual.tone}`} data-community-slug={slug} data-community-status={!exists?"unavailable":active?"active":"closed"} {...({ href: "/communities/" + slug } as React.HTMLAttributes<HTMLElement>)} role="link" tabIndex={active?0:-1} aria-disabled={!active?true:undefined} onClick={(event)=>{if(!active)return;const target=event.target as HTMLElement;if(target.closest("a,button,input,select,textarea,[role=button]"))return;router.push("/communities/"+slug);}} onKeyDown={(event)=>{if(active&&event.key==="Enter"){event.preventDefault();router.push("/communities/"+slug);}}}>
      <div className={`community-card-scene community-card-scene-${slug}`} aria-hidden="true">
       <img src={visual.scene} alt="" loading={visual.order>3?"lazy":"eager"}/>
      </div>
      <div className="community-card-content" dir="ltr">
       <div className="community-card-heading">
        <span className="community-card-badge-wrap"><img className={`community-card-badge ${slug==="free-fire"||slug==="fortnite"?"community-card-badge-inset":""} ${slug==="pubg-mobile"||slug==="call-of-duty-mobile"?"community-card-badge-safe":""} ${slug==="call-of-duty-mobile"?"community-card-badge-compact":""} ${slug==="free-fire"?"community-card-badge-free-fire":""}`} src={visual.badge} alt="" aria-hidden="true"/></span>
        <div className="community-card-title-group" dir={language==="ar"?"rtl":"ltr"}>
         <h3 className={`community-card-name community-card-name-${slug}`}><strong className="community-name-first">{slug==="reflex-mobile"?"REFLEX":nameLead}</strong>{nameRest&&<> <span className="community-name-gold">{nameRest}</span></>}{slug==="reflex-mobile"&&<span className="community-beta-badge">{labels.beta}</span>}</h3>
         <span className="community-card-status">{labels.community}</span>
         {slug==="reflex-mobile"&&<span className="community-original-mark">{labels.mtOriginal}</span>}
         
         {slug==="reflex-mobile"&&(exists?<Link className="community-waitlist-button" href={"/communities/"+slug}>{labels.joinWaitlist}</Link>:<span className="community-waitlist-button is-disabled">{labels.joinWaitlist}</span>)}
        </div>
       </div>
       <div className="community-card-metrics" aria-label={name+" community statistics"}>
        <span className="community-card-metric"><span className="community-metric-icon" aria-hidden="true">♙</span><b className="community-metric-value community-member-count">{metric?metric.members.toLocaleString(language):"—"}</b><span>{metric?.members===1?labels.member:labels.members}</span></span>
        <span className="community-card-metric">{metric && metric.onlineNow > 0 && <span className="community-online-dot" aria-hidden="true"/>}<b className="community-metric-value">{metric?metric.onlineNow.toLocaleString(language):"—"}</b><span>{labels.onlineNow}</span></span>
        <span className="community-card-metric"><b className="community-metric-value">{metric?metric.activeToday.toLocaleString(language):"—"}</b><span>{labels.activeToday}</span></span>
       </div>
       <div className={`community-feature-row community-feature-row-${features.length}`} aria-label={name+" sections"}>
        {features.map(feature=><Link className="community-feature community-sections-button" href={"/communities/"+slug} key={feature.key} aria-label={labels.sections}>
         <span className="community-feature-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" focusable="false"><rect x="2" y="2" width="7" height="7" rx="1.4"/><rect x="15" y="2" width="7" height="7" rx="1.4"/><rect x="2" y="15" width="7" height="7" rx="1.4"/><rect x="15" y="15" width="7" height="7" rx="1.4"/><path d="M12 8.4 13.15 10.8 15.8 11.15 13.9 12.95 14.4 15.55 12 14.3 9.6 15.55 10.1 12.95 8.2 11.15 10.85 10.8Z" fill="currentColor" stroke="none"/></svg>
         </span>
         <span className="community-feature-label">{labels.sections}</span>
        </Link>)}
       </div>
       <div className="community-card-actions">
        <Link className="community-play-button" href={"/communities/"+slug} aria-label={labels.playNow}>
         <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m10 8 7 4-7 4z" fill="currentColor" stroke="none"/></svg>
         <span>{labels.playNow}</span>
        </Link>
        {active?<Link className="community-enter-button" href={"/communities/"+slug}><span className="community-enter-label">{labels.enterCommunity}</span><span className="community-enter-arrow" aria-hidden="true">↗</span></Link>:<span className="community-enter-button is-disabled" aria-disabled="true"><span className="community-enter-label">{labels.enterCommunity}</span></span>}
       </div>

      
      </div>
     </article>
     {displayName&&community?.membershipStatus==="PENDING"&&<span className="community-waitlist-status">{t.waitlist}</span>}
    </div>;
   })}</div>
  </section>
  <section className="arena-section lobby-portals" id="portals"><header className="section-head"><div><small>{t.portalsSectionPrefix} {t.portalLabel}</small><h2>{t.portals}</h2></div></header><PortalGrid lang={language}/></section>
  <footer className="arena-footer"><Link href="/" className="arena-brand"><span><b>MT ARENA</b><small>{t.brandTagline}</small></span></Link><small>{t.copyrightBrand} · {t.footer}</small></footer>
 </main>;
}
