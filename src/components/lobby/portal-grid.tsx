import Link from "next/link";
import styles from "./portal-grid.module.css";

type Lang = "en" | "ar" | "hi";
const labels = {
  en: {
    blog: ["COMMUNITY BLOG", "Articles, videos and player-created guides.", "COMING SOON"],
    channels: ["OFFICIAL CHANNELS", "Follow MT ARENA's verified platform channels.", "COMING SOON"],
    studio: ["MT STUDIO", "Creator tools and live experiences.", "COMING SOON"],
    arcade: ["MT ARCADE", "Original MT ARENA mini-game experiences.", "OPEN ARCADE"],
  },
  ar: {
    blog: ["مدونة المجتمع", "مقالات وفيديوهات وأدلة من إعداد اللاعبين.", "قريباً"],
    channels: ["القنوات الرسمية", "تابع قنوات MT ARENA الرسمية والموثقة.", "قريباً"],
    studio: ["MT STUDIO", "أدوات المبدعين وتجارب البث المباشر.", "قريباً"],
    arcade: ["MT ARCADE", "تجارب ألعاب مصغرة أصلية من MT ARENA.", "افتح الأركيد"],
  },
  hi: {
    blog: ["COMMUNITY BLOG", "लेख, वीडियो और खिलाड़ियों की गाइड।", "जल्द आ रहा है"],
    channels: ["OFFICIAL CHANNELS", "MT ARENA के सत्यापित चैनल देखें।", "जल्द आ रहा है"],
    studio: ["MT STUDIO", "क्रिएटर टूल और लाइव अनुभव।", "जल्द आ रहा है"],
    arcade: ["MT ARCADE", "MT ARENA के मौलिक मिनी-गेम अनुभव।", "आर्केड खोलें"],
  },
} as const;

export default function PortalGrid({ lang }: { lang: Lang }) {
  const t = labels[lang];
  const portals = [
    { key: "blog", icon: "✧", href: null },
    { key: "channels", icon: "◉", href: null },
    { key: "studio", icon: "◇", href: null },
    { key: "arcade", icon: "▣", href: "/arcade" },
  ] as const;

  return (
    <div className={styles.grid}>
      {portals.map((portal, index) => {
        const [title, description, status] = t[portal.key];
        const content = (
          <>
            <span className={styles.icon} aria-hidden="true">{portal.icon}</span>
            <small>0{index + 1} / MT PORTAL</small>
            <h3>{title}</h3>
            <p>{description}</p>
            <b>{status} {portal.href ? "↗" : "·"}</b>
          </>
        );
        return portal.href ? (
          <Link className={styles.card} href={portal.href} key={portal.key}>{content}</Link>
        ) : (
          <article className={styles.card} key={portal.key} aria-label={`${title} ${status}`}>{content}</article>
        );
      })}
    </div>
  );
}
