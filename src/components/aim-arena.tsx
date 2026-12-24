"use client";

import { useEffect, useState } from "react";

type AimArenaLanguage = "en" | "ar" | "hi" | "pt" | "de";

const copy: Record<
  AimArenaLanguage,
  {
    time: string;
    score: string;
    accuracy: string;
    hitTarget: string;
    playField: string;
    ready: string;
    complete: string;
    restart: string;
    playAgain: string;
    start: string;
    hits: string;
    misses: string;
    xpDemo: string;
  }
> = {
  en: {
    time: "TIME",
    score: "SCORE",
    accuracy: "ACCURACY",
    hitTarget: "Hit target",
    playField: "Aim game area. Press Enter or Space to record a miss.",
    ready: "READY? PRESS START",
    complete: "RUN COMPLETE",
    restart: "RESTART",
    playAgain: "PLAY AGAIN",
    start: "START 30-SECOND RUN",
    hits: "Hits",
    misses: "Misses",
    xpDemo: "XP saved: 0 · Demo",
  },
  ar: {
    time: "الوقت",
    score: "النقاط",
    accuracy: "الدقة",
    hitTarget: "اضرب الهدف",
    playField: "منطقة التصويب. اضغط Enter أو المسافة لتسجيل إخفاق.",
    ready: "مستعد؟ اضغط ابدأ",
    complete: "انتهى التحدي",
    restart: "إعادة البدء",
    playAgain: "العب مجدداً",
    start: "ابدأ تحدي 30 ثانية",
    hits: "الإصابات",
    misses: "الإخفاقات",
    xpDemo: "الخبرة المحفوظة: 0 · تجريبي",
  },
  hi: {
    time: "समय",
    score: "स्कोर",
    accuracy: "सटीकता",
    hitTarget: "लक्ष्य पर निशाना लगाएँ",
    playField: "निशाना क्षेत्र। चूक दर्ज करने के लिए Enter या Space दबाएँ।",
    ready: "तैयार? शुरू करें",
    complete: "चुनौती पूरी हुई",
    restart: "फिर से शुरू करें",
    playAgain: "दोबारा खेलें",
    start: "30 सेकंड की चुनौती शुरू करें",
    hits: "सफल निशाने",
    misses: "चूक",
    xpDemo: "सहेजा गया XP: 0 · डेमो",
  },
  pt: {
    time: "TEMPO",
    score: "PONTUAÇÃO",
    accuracy: "PRECISÃO",
    hitTarget: "Acerte o alvo",
    playField: "Área de mira. Pressione Enter ou Espaço para registrar um erro.",
    ready: "PRONTO? TOQUE EM INICIAR",
    complete: "DESAFIO CONCLUÍDO",
    restart: "REINICIAR",
    playAgain: "JOGAR NOVAMENTE",
    start: "INICIAR DESAFIO DE 30 SEGUNDOS",
    hits: "Acertos",
    misses: "Erros",
    xpDemo: "XP salvo: 0 · Demonstração",
  },
  de: {
    time: "ZEIT",
    score: "PUNKTE",
    accuracy: "GENAUIGKEIT",
    hitTarget: "Ziel treffen",
    playField: "Zielfeld. Drücke Enter oder Leertaste, um einen Fehlschuss zu zählen.",
    ready: "BEREIT? STARTEN",
    complete: "RUN ABGESCHLOSSEN",
    restart: "NEU STARTEN",
    playAgain: "NOCHMAL SPIELEN",
    start: "30-SEKUNDEN-RUN STARTEN",
    hits: "Treffer",
    misses: "Fehlschüsse",
    xpDemo: "Gespeicherte XP: 0 · Demo",
  },
};

export default function AimArena({
  lang = "en",
}: {
  lang?: AimArenaLanguage;
}) {
  const ar = lang === "ar";
  const t = copy[lang];

  const [active, setActive] = useState(false);
  const [time, setTime] = useState(30);
  const [hits, setHits] = useState(0);
  const [miss, setMiss] = useState(0);
  const [pos, setPos] = useState({ x: 50, y: 50 });

  useEffect(() => {
    if (!active) return;

    const interval = window.setInterval(() => {
      setTime((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearInterval(interval);
  }, [active]);

  useEffect(() => {
    if (time === 0) {
      setActive(false);
    }
  }, [time]);

  function start() {
    setTime(30);
    setHits(0);
    setMiss(0);
    setPos({
      x: 15 + Math.random() * 70,
      y: 15 + Math.random() * 70,
    });
    setActive(true);
  }

  function hit() {
    if (!active) return;

    setHits((current) => current + 1);
    setPos({
      x: 12 + Math.random() * 76,
      y: 12 + Math.random() * 76,
    });
  }

  function missTarget() {
    if (active) {
      setMiss((current) => current + 1);
    }
  }

  const accuracy =
    hits + miss > 0
      ? Math.round((hits / (hits + miss)) * 100)
      : 0;

  return (
    <div className="aim-game" lang={lang} dir={ar ? "rtl" : "ltr"}>
      <div className="aim-score">
        <span>
          {t.time} <b>{time}s</b>
        </span>
        <span>
          {t.score} <b>{hits * 100}</b>
        </span>
        <span>
          {t.accuracy} <b>{accuracy}%</b>
        </span>
      </div>

      <div
        className="aim-field"
        role="group"
        tabIndex={active ? 0 : -1}
        aria-label={t.playField}
        onClick={missTarget}
        onKeyDown={(event) => {
          if (
            event.target === event.currentTarget &&
            (event.key === "Enter" || event.key === " ")
          ) {
            event.preventDefault();
            missTarget();
          }
        }}
        style={{ touchAction: active ? "none" : "pan-y" }}
      >
        {active ? (
          <button
            type="button"
            className="aim-target"
            style={{
              left: `${pos.x}%`,
              top: `${pos.y}%`,
            }}
            onClick={(event) => {
              event.stopPropagation();
              hit();
            }}
            aria-label={t.hitTarget}
          />
        ) : time === 0 ? (
          <span role="status" aria-live="polite" aria-atomic="true">
            {t.complete}
          </span>
        ) : (
          <span>{t.ready}</span>
        )}
      </div>

      <button type="button" className="aim-start" onClick={start}>
        {active
          ? t.restart
          : time === 0
            ? t.playAgain
            : t.start}
      </button>

      <small>
        {t.hits} {hits} · {t.misses} {miss} · {t.xpDemo}
      </small>
    </div>
  );
}
