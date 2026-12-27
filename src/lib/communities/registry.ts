import type { Language } from "@/lib/i18n";

/**
 * Presentation-only community metadata.
 * Names, existence and enabled state must always come from the database.
 */
export const COMMUNITY_ORDER = [
  "reflex-mobile",
  "pubg-mobile",
  "free-fire",
  "call-of-duty-mobile",
  "fortnite",
  "roblox",
] as const;

export type CommunitySlug = (typeof COMMUNITY_ORDER)[number];

type CommunityVisual = {
  mark: string;
  tone: "gold" | "ember" | "steel" | "violet" | "cyan";
  order: number;
  badge: string;
  scene: string;
  fallbackName: string;
  description: Record<Language, string>;
};

export const COMMUNITY_VISUALS: Record<CommunitySlug, CommunityVisual> = {
  "reflex-mobile": {
    mark: "REFLEX",
    tone: "violet",
    order: 1,
    badge: "/images/badge-reflex-mobile.webp",
    scene: "/images/community-reflex-mobile.webp",
    fallbackName: "Reflex Mobile",
    description: {
      en: "Sharpen your aim, master your reflexes and rise through the arena.",
      ar: "طوّر دقتك، وأتقن سرعة رد الفعل، وتقدّم في ساحة المنافسة.",
      hi: "अपना निशाना और प्रतिक्रिया तेज़ करें और एरीना में आगे बढ़ें।",
      pt: "Aprimore sua mira, domine seus reflexos e avance na arena.",
      de: "Verbessere dein Zielgefühl, meistere deine Reflexe und steige in der Arena auf.",
    },
  },
  "pubg-mobile": {
    mark: "PUBG",
    tone: "gold",
    order: 2,
    badge: "/images/badge-pubg-mobile.webp",
    scene: "/images/mt-scene-pubg-wide-v4.webp",
    fallbackName: "PUBG Mobile",
    description: {
      en: "Team up, compete in battle royale and prove your survival skills.",
      ar: "كوّن فريقك، وتنافس في باتل رويال، وأثبت مهاراتك في البقاء.",
      hi: "टीम बनाएँ, बैटल रॉयल में मुकाबला करें और अपनी सर्वाइवल स्किल दिखाएँ।",
      pt: "Monte sua equipe, dispute o battle royale e prove suas habilidades de sobrevivência.",
      de: "Spiele im Team, tritt im Battle Royale an und beweise dein Können.",
    },
  },
  "free-fire": {
    mark: "FF",
    tone: "ember",
    order: 3,
    badge: "/images/badge-free-fire.webp",
    scene: "/images/mt-scene-freefire-wide-v3.webp",
    fallbackName: "Free Fire",
    description: {
      en: "Move fast, play smart and claim your place in every match.",
      ar: "تحرّك بسرعة، والعب بذكاء، واصنع مكانك في كل مواجهة.",
      hi: "तेज़ खेलें, समझदारी से आगे बढ़ें और हर मुकाबले में अपनी जगह बनाएँ।",
      pt: "Jogue rápido, pense estrategicamente e conquiste seu espaço em cada partida.",
      de: "Spiele schnell, handle clever und sichere dir deinen Platz in jedem Match.",
    },
  },
  "call-of-duty-mobile": {
    mark: "COD",
    tone: "steel",
    order: 4,
    badge: "/images/badge-call-of-duty-mobile.webp",
    scene: "/images/mt-scene-cod-wide-v4.webp",
    fallbackName: "Call of Duty Mobile",
    description: {
      en: "Build your loadout, coordinate your squad and compete with precision.",
      ar: "جهّز عتادك، ونسّق مع فريقك، ونافس بأعلى درجات الدقة.",
      hi: "अपना लोडआउट तैयार करें, टीम के साथ तालमेल बनाएँ और सटीक मुकाबला करें।",
      pt: "Prepare seu equipamento, coordene seu esquadrão e compita com precisão.",
      de: "Stelle deine Ausrüstung zusammen, koordiniere dein Team und kämpfe präzise.",
    },
  },
  fortnite: {
    mark: "FN",
    tone: "violet",
    order: 5,
    badge: "/images/badge-fortnite.webp",
    scene: "/images/mt-scene-fortnite-wide-v4.webp",
    fallbackName: "Fortnite",
    description: {
      en: "Create, explore and compete in a world shaped by your imagination.",
      ar: "ابتكر واستكشف وتنافس في عالم تصنعه مخيلتك.",
      hi: "अपनी कल्पना से बनी दुनिया में बनाएँ, खोजें और मुकाबला करें।",
      pt: "Crie, explore e compita em um mundo moldado pela sua imaginação.",
      de: "Erschaffe, entdecke und spiele in einer Welt, die deine Fantasie formt.",
    },
  },
  roblox: {
    mark: "RBX",
    tone: "cyan",
    order: 6,
    badge: "/images/badge-roblox.webp",
    scene: "/images/mt-scene-roblox-wide-v4.webp",
    fallbackName: "Roblox",
    description: {
      en: "Discover new experiences, build together and find your community.",
      ar: "اكتشف تجارب جديدة، وابنِ مع الآخرين، واعثر على مجتمعك.",
      hi: "नए अनुभव खोजें, मिलकर बनाएँ और अपना समुदाय पाएँ।",
      pt: "Descubra novas experiências, crie em conjunto e encontre sua comunidade.",
      de: "Entdecke neue Erlebnisse, erschaffe gemeinsam und finde deine Community.",
    },
  },
};
