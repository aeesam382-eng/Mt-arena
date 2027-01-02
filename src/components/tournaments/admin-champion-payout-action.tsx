"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Language = "ar" | "en";

type Props = {
  language: Language;
  tournamentId: string;
  hasChampion: boolean;
  canManageRewards: boolean;
};

type PayoutResponse = {
  batch?: {
    id?: unknown;
    status?: unknown;
  };
  item?: {
    id?: unknown;
    status?: unknown;
    assetType?: unknown;
    amount?: unknown;
  };
};

const COPY = {
  en: {
    eyebrow: "CHAMPION REWARD · ADMIN",
    title: "Champion payout",
    description:
      "Prepare the champion reward payout from the frozen tournament snapshot. This creates the payout records; it does not pay or release the reward. Repeated requests are safe: the service will not create a second payout.",
    action: "Prepare champion reward",
    busy: "Preparing…",
    confirm:
      "Prepare the champion reward payout from the frozen snapshot? This will create the payout records but will not pay the reward.",
    success: "Champion payout prepared successfully.",
    batch: "Payout batch",
    item: "Payout item",
    status: "Status",
    asset: "Asset",
    amount: "Amount",
    failed: "The champion payout could not be prepared. Please try again later.",
  },
  ar: {
    eyebrow: "مكافأة البطل · الإدارة",
    title: "دفعة مكافأة البطل",
    description:
      "إعداد دفعة مكافأة البطل اعتماداً على لقطة مكافآت البطولة المجمدة. ينشئ هذا الإجراء سجلات الدفعة فقط ولا يصرف المكافأة. تكرار الطلب آمن؛ إذ لا تنشئ الخدمة دفعة ثانية.",
    action: "إعداد مكافأة البطل",
    busy: "جارٍ الإعداد…",
    confirm:
      "هل تريد إعداد دفعة مكافأة البطل من اللقطة المجمدة؟ سينشئ ذلك سجلات الدفعة دون صرف المكافأة.",
    success: "تم إعداد دفعة مكافأة البطل بنجاح.",
    batch: "دفعة الصرف",
    item: "عنصر الصرف",
    status: "الحالة",
    asset: "الأصل",
    amount: "المبلغ",
    failed: "تعذر إعداد مكافأة البطل حالياً. يرجى المحاولة لاحقاً.",
  },
} satisfies Record<Language, Record<string, string>>;

function localizedServerMessage(payload: unknown, language: Language, fallback: string): string {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return fallback;
  const error = (payload as { error?: unknown }).error;
  if (!error || typeof error !== "object" || Array.isArray(error)) return fallback;
  const value = (error as Record<string, unknown>)[language];
  return typeof value === "string" && value.trim() ? value : fallback;
}

function displayValue(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "—";
}

export default function AdminChampionPayoutAction({
  language,
  tournamentId,
  hasChampion,
  canManageRewards,
}: Props) {
  const router = useRouter();
  const t = COPY[language === "ar" ? "ar" : "en"];
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
    payout?: PayoutResponse;
  } | null>(null);

  if (!hasChampion || !canManageRewards) return null;

  async function submit() {
    if (busy) return;
    if (!window.confirm(t.confirm)) return;

    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/champion-payout`,
        {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            Accept: "application/json",
            "X-MT-Arena-CSRF": "1",
          },
        },
      );

      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        setFeedback({
          kind: "error",
          text: localizedServerMessage(payload, language, t.failed),
        });
        return;
      }

      const payout = payload && typeof payload === "object" && !Array.isArray(payload)
        ? payload as PayoutResponse
        : {};
      setFeedback({ kind: "success", text: t.success, payout });
      router.refresh();
    } catch {
      setFeedback({ kind: "error", text: t.failed });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="tournament-panel" dir={language === "ar" ? "rtl" : "ltr"} lang={language}>
      <div className="tournament-panel-header">
        <div>
          <p className="tournament-eyebrow">{t.eyebrow}</p>
          <h2 className="tournament-section-title">{t.title}</h2>
          <p className="tournament-description">{t.description}</p>
        </div>
      </div>

      <div className="tournament-admin-toolbar">
        <button
          className="tournament-button tournament-button-primary"
          type="button"
          disabled={busy}
          onClick={() => void submit()}
        >
          {busy ? t.busy : t.action}
        </button>
      </div>

      {feedback ? (
        <div
          className={feedback.kind === "success" ? "tournament-review-state is-approved" : "tournament-review-state is-rejected"}
          role={feedback.kind === "success" ? "status" : "alert"}
        >
          <p>{feedback.text}</p>
          {feedback.kind === "success" && feedback.payout ? (
            <div className="tournament-admin-grid">
              <div className="tournament-field">
                <span className="tournament-label">{t.batch}</span>
                <p className="tournament-description">{displayValue(feedback.payout.batch?.id)}</p>
                <p className="tournament-description">{t.status}: {displayValue(feedback.payout.batch?.status)}</p>
              </div>
              <div className="tournament-field">
                <span className="tournament-label">{t.item}</span>
                <p className="tournament-description">{displayValue(feedback.payout.item?.id)}</p>
                <p className="tournament-description">{t.status}: {displayValue(feedback.payout.item?.status)}</p>
                <p className="tournament-description">{t.asset}: {displayValue(feedback.payout.item?.assetType)}</p>
                <p className="tournament-description">{t.amount}: <span dir="ltr">{displayValue(feedback.payout.item?.amount)}</span></p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
