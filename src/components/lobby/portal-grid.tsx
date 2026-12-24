import Link from "next/link";
import styles from "./portal-grid.module.css";
import type { Language } from "@/lib/i18n";

type PortalCopy = {
 portalEyebrow: string;
 blog: [string, string, string];
 channels: [string, string, string];
 studio: [string, string, string];
 arcade: [string, string, string];
};

const labels: Record<Language, PortalCopy> = {
 en:{portalEyebrow:"MT PORTAL",blog:["COMMUNITY BLOG","Articles, videos and player-created guides.","COMING SOON"],channels:["OFFICIAL CHANNELS","Follow MT ARENA's verified platform channels.","COMING SOON"],studio:["MT STUDIO","Creator tools and live experiences.","COMING SOON"],arcade:["MT ARCADE","Original MT ARENA mini-game experiences.","OPEN ARCADE"]},
 ar:{portalEyebrow:"بوابة MT",blog:["مدونة المجتمع","مقالات وفيديوهات وأدلة من إعداد اللاعبين.","قريباً"],channels:["القنوات الرسمية","تابع قنوات MT ARENA الرسمية والموثقة.","قريباً"],studio:["MT STUDIO","أدوات المبدعين وتجارب البث المباشر.","قريباً"],arcade:["MT ARCADE","تجارب ألعاب مصغرة أصلية من MT ARENA.","افتح الأركيد"]},
 hi:{portalEyebrow:"MT पोर्टल",blog:["कम्युनिटी ब्लॉग","लेख, वीडियो और खिलाड़ियों द्वारा बनाई गई गाइड।","जल्द आ रहा है"],channels:["आधिकारिक चैनल","MT ARENA के सत्यापित प्लेटफ़ॉर्म चैनल देखें।","जल्द आ रहा है"],studio:["MT STUDIO","क्रिएटर टूल और लाइव अनुभव।","जल्द आ रहा है"],arcade:["MT ARCADE","MT ARENA के मौलिक मिनी-गेम अनुभव।","आर्केड खोलें"]},
 pt:{portalEyebrow:"PORTAL MT",blog:["BLOG DA COMUNIDADE","Artigos, vídeos e guias criados por jogadores.","EM BREVE"],channels:["CANAIS OFICIAIS","Siga os canais oficiais verificados da MT ARENA.","EM BREVE"],studio:["MT STUDIO","Ferramentas para criadores e experiências ao vivo.","EM BREVE"],arcade:["MT ARCADE","Experiências originais de minijogos da MT ARENA.","ABRIR ARCADE"]},
 de:{portalEyebrow:"MT-PORTAL",blog:["COMMUNITY-BLOG","Artikel, Videos und von Spielern erstellte Guides.","DEMNÄCHST"],channels:["OFFIZIELLE KANÄLE","Folge den verifizierten MT-ARENA-Kanälen.","DEMNÄCHST"],studio:["MT STUDIO","Creator-Tools und Live-Erlebnisse.","DEMNÄCHST"],arcade:["MT ARCADE","Originelle Mini-Game-Erlebnisse von MT ARENA.","ARCADE ÖFFNEN"]}
};
export default function PortalGrid({lang}:{lang:Language}) {
 const t=labels[lang]; const portals=[{key:"blog",icon:"✧",href:null},{key:"channels",icon:"◉",href:null},{key:"studio",icon:"◇",href:null},{key:"arcade",icon:"▣",href:"/arcade"}] as const;
 return <div className={styles.grid}>{portals.map((portal,index)=>{const [title,description,status]=t[portal.key];const content=<><span className={styles.icon} aria-hidden="true">{portal.icon}</span><small>0{index+1} / {t.portalEyebrow}</small><h3>{title}</h3><p>{description}</p><b>{status} {portal.href?"↗":"·"}</b></>;return portal.href?<Link className={styles.card} href={portal.href} key={portal.key}>{content}</Link>:<article className={styles.card} key={portal.key} aria-label={`${title} ${status}`}>{content}</article>;})}</div>;
}
