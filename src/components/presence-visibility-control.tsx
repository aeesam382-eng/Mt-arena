"use client";

import { useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";

const copy = {
  en: {
    sectionLabel: "Presence privacy settings",
    title: "Presence visibility",
    description: "When enabled, your account will not appear in the currently online list. Aggregated historical statistics remain anonymous.",
    enabled: "My presence is hidden",
    disabled: "Show my presence",
    saveError: "Could not save your privacy setting. Please try again.",
  },
  ar: {
    sectionLabel: "إعدادات خصوصية الحضور",
    title: "خصوصية الظهور",
    description: "عند التفعيل لن يظهر حسابك ضمن المتواجدين الآن. تبقى الإحصاءات التاريخية المجمعة مجهولة الهوية.",
    enabled: "إخفاء ظهوري مفعّل",
    disabled: "إظهار حضوري",
    saveError: "تعذر حفظ إعداد الخصوصية. يرجى المحاولة مرة أخرى.",
  },
  hi: {
    sectionLabel: "उपस्थिति गोपनीयता सेटिंग्स",
    title: "उपस्थिति दृश्यता",
    description: "चालू होने पर आपका खाता अभी ऑनलाइन सदस्यों की सूची में नहीं दिखेगा। एकत्रित ऐतिहासिक आँकड़े गुमनाम रहेंगे।",
    enabled: "मेरी उपस्थिति छिपी हुई है",
    disabled: "मेरी उपस्थिति दिखाएँ",
    saveError: "गोपनीयता सेटिंग सहेजी नहीं जा सकी। कृपया फिर से प्रयास करें।",
  },
  pt: {
    sectionLabel: "Definições de privacidade da presença",
    title: "Visibilidade da presença",
    description: "Quando ativada, a sua conta não aparecerá na lista de pessoas online. As estatísticas históricas agregadas permanecem anónimas.",
    enabled: "A minha presença está oculta",
    disabled: "Mostrar a minha presença",
    saveError: "Não foi possível guardar a definição de privacidade. Tente novamente.",
  },
  de: {
    sectionLabel: "Einstellungen zum Anwesenheitsstatus",
    title: "Sichtbarkeit des Anwesenheitsstatus",
    description: "Wenn diese Option aktiviert ist, erscheint dein Konto nicht in der Liste der aktuell Online befindlichen Personen. Zusammengefasste historische Statistiken bleiben anonym.",
    enabled: "Mein Anwesenheitsstatus ist verborgen",
    disabled: "Meinen Anwesenheitsstatus anzeigen",
    saveError: "Die Datenschutzeinstellung konnte nicht gespeichert werden. Bitte versuche es erneut.",
  },
} as const;

export default function PresenceVisibilityControl({ initialHidden }: { initialHidden: boolean }) {
  const { language } = useLanguage();
  const text = copy[language];
  const [hidden, setHidden] = useState(initialHidden);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  async function change(next: boolean) {
    setSaving(true);
    setError(false);
    try {
      const response = await fetch("/api/presence/visibility", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ hidePresence: next }),
      });
      if (!response.ok) throw new Error("PRESENCE_VISIBILITY_SAVE_FAILED");
      const data = await response.json() as { hidePresence: boolean };
      setHidden(data.hidePresence);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-label={text.sectionLabel} style={{ marginTop: 22, padding: 16, border: "1px solid #ffffff18", borderRadius: 14 }}>
      <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>{text.title}</h2>
      <p style={{ margin: "0 0 12px", color: "#9baac0", fontSize: 12, lineHeight: 1.8 }}>{text.description}</p>
      <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: saving ? "wait" : "pointer" }}>
        <input type="checkbox" checked={hidden} disabled={saving} onChange={event => void change(event.target.checked)} />
        <strong style={{ fontSize: 13 }}>{hidden ? text.enabled : text.disabled}</strong>
      </label>
      {error && <p role="alert" style={{ color: "#ff9b9b", fontSize: 12 }}>{text.saveError}</p>}
    </section>
  );
}
