"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Language = "ar" | "en";
type TournamentStatus =
  | "DRAFT"
  | "PUBLISHED"
  | "REGISTRATION_OPEN"
  | "REGISTRATION_CLOSED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

type Props = {
  language: Language;
  tournamentId: string;
  status: TournamentStatus;
  registrationOpensAt: string | Date | null;
  registrationClosesAt: string | Date;
  startsAt: string | Date;
  capacity: number;
  registeredEntries: number;
  hasChampion: boolean;
  canStartTournament?: boolean;
};

type Action = "publish" | "open-registration" | "close-registration" | "complete" | "cancel";

const COPY = {
  en: {
    eyebrow: "TOURNAMENT LIFECYCLE · ADMIN",
    title: "Tournament lifecycle",
    current: "Current status",
    dates: "Schedule",
    opens: "Registration opens",
    closes: "Registration closes",
    starts: "Tournament starts",
    capacity: "Registered / capacity",
    statuses: {
      DRAFT: "Draft",
      PUBLISHED: "Published",
      REGISTRATION_OPEN: "Registration open",
      REGISTRATION_CLOSED: "Registration closed",
      IN_PROGRESS: "In progress",
      COMPLETED: "Completed",
      CANCELLED: "Cancelled",
    },
    actions: {
      publish: "Publish tournament",
      "open-registration": "Open registration",
      "close-registration": "Close registration",
      complete: "Complete tournament",
      cancel: "Cancel tournament",
    },
    hints: {
      waitOpen: "Registration can open when its scheduled opening time arrives.",
      waitClose: "Registration closes when its scheduled closing time arrives or capacity is reached.",
      waitChampion: "A champion must be recorded before the tournament can be completed.",
      unavailable: "No lifecycle transition is currently available.",
    },
    confirmCancel: "Cancel this tournament? This action cannot be undone.",
    start: "Start tournament",
    confirmStart: "Start this tournament now? Starting it freezes the tournament rewards policy.",
    waitStart: "The tournament start time has not arrived yet.",
    permissionStart: "You do not have permission to start this tournament.",
    startSuccess: "Tournament started successfully.",
    startFailed: "The tournament could not be started. Please try again later.",
    success: "Tournament status updated successfully.",
    failed: "The lifecycle action could not be completed. Please try again.",
    busy: "Processing…",
  },
  ar: {
    eyebrow: "دورة حياة البطولة · الإدارة",
    title: "دورة حياة البطولة",
    current: "الحالة الحالية",
    dates: "المواعيد",
    opens: "فتح التسجيل",
    closes: "إغلاق التسجيل",
    starts: "بداية البطولة",
    capacity: "المسجلون / السعة",
    statuses: {
      DRAFT: "مسودة",
      PUBLISHED: "منشورة",
      REGISTRATION_OPEN: "التسجيل مفتوح",
      REGISTRATION_CLOSED: "التسجيل مغلق",
      IN_PROGRESS: "قيد التنفيذ",
      COMPLETED: "مكتملة",
      CANCELLED: "ملغاة",
    },
    actions: {
      publish: "نشر البطولة",
      "open-registration": "فتح التسجيل",
      "close-registration": "إغلاق التسجيل",
      complete: "إكمال البطولة",
      cancel: "إلغاء البطولة",
    },
    hints: {
      waitOpen: "يمكن فتح التسجيل عند حلول موعد فتحه المحدد.",
      waitClose: "يُغلق التسجيل عند حلول موعد الإغلاق أو اكتمال السعة.",
      waitChampion: "يجب تسجيل بطل البطولة قبل إكمالها.",
      unavailable: "لا يوجد انتقال متاح لدورة الحياة حالياً.",
    },
    confirmCancel: "هل تريد إلغاء هذه البطولة؟ لا يمكن التراجع عن هذا الإجراء.",
    start: "بدء البطولة",
    confirmStart: "هل تريد بدء البطولة الآن؟ سيؤدي البدء إلى تثبيت سياسة مكافآت البطولة.",
    waitStart: "لم يحِن موعد بدء البطولة بعد.",
    permissionStart: "ليست لديك صلاحية بدء هذه البطولة.",
    startSuccess: "تم بدء البطولة بنجاح.",
    startFailed: "تعذر بدء البطولة حالياً. يرجى المحاولة لاحقاً.",
    success: "تم تحديث حالة البطولة بنجاح.",
    failed: "تعذر تنفيذ إجراء دورة الحياة. حاول مجدداً.",
    busy: "جارٍ التنفيذ…",
  },
} satisfies Record<Language, {
  eyebrow: string;
  title: string;
  current: string;
  dates: string;
  opens: string;
  closes: string;
  starts: string;
  capacity: string;
  statuses: Record<TournamentStatus, string>;
  actions: Record<Action, string>;
  hints: Record<"waitOpen" | "waitClose" | "waitChampion" | "unavailable", string>;
  confirmCancel: string;
  start: string;
  confirmStart: string;
  waitStart: string;
  permissionStart: string;
  startSuccess: string;
  startFailed: string;
  success: string;
  failed: string;
  busy: string;
}>;

function timestamp(value: string | Date | null): number | null {
  if (value === null) return null;
  const parsed = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatDate(value: string | Date | null, language: Language): string {
  const time = timestamp(value);
  if (time === null) return "—";
  return new Intl.DateTimeFormat(language === "ar" ? "ar" : "en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(time));
}

function localizedServerMessage(payload: unknown, language: Language, fallback: string): string {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return fallback;
  const message = (payload as { message?: unknown }).message;
  if (!message || typeof message !== "object" || Array.isArray(message)) return fallback;
  const value = (message as Record<string, unknown>)[language];
  return typeof value === "string" && value.trim() ? value : fallback;
}

export default function AdminTournamentLifecycleActions({
  language,
  tournamentId,
  status,
  registrationOpensAt,
  registrationClosesAt,
  startsAt,
  capacity,
  registeredEntries,
  hasChampion,
  canStartTournament = false,
}: Props) {
  const router = useRouter();
  const t = COPY[language === "ar" ? "ar" : "en"];
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const now = Date.now();
  const opensAt = timestamp(registrationOpensAt);
  const closesAt = timestamp(registrationClosesAt);
  const full = registeredEntries >= capacity;
  const closeDue = closesAt !== null && closesAt <= now;
  const startTime = timestamp(startsAt);
  const startDue = startTime !== null && startTime <= now;
  const showStartHint = status === "REGISTRATION_CLOSED" && (!canStartTournament || !startDue);

  let nextAction: Exclude<Action, "cancel"> | null = null;
  let hint: string | null = null;

  if (status === "DRAFT") {
    nextAction = "publish";
  } else if (status === "PUBLISHED") {
    if (closeDue || full) nextAction = "close-registration";
    else if (opensAt === null || opensAt <= now) nextAction = "open-registration";
    else hint = t.hints.waitOpen;
  } else if (status === "REGISTRATION_OPEN") {
    if (closeDue || full) nextAction = "close-registration";
    else hint = t.hints.waitClose;
  } else if (status === "IN_PROGRESS") {
    if (hasChampion) nextAction = "complete";
    else hint = t.hints.waitChampion;
  } else if (status !== "REGISTRATION_CLOSED" && status !== "COMPLETED" && status !== "CANCELLED") {
    hint = t.hints.unavailable;
  }

  const canCancel = status !== "COMPLETED" && status !== "CANCELLED" && !hasChampion;

  async function submitStart() {
    if (busy || !canStartTournament || status !== "REGISTRATION_CLOSED" || !startDue) return;
    if (!window.confirm(t.confirmStart)) return;
    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/tournaments/${encodeURIComponent(tournamentId)}/start`, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { Accept: "application/json", "X-MT-Arena-CSRF": "1" },
      });
      let payload: unknown = null;
      try { payload = await response.json(); } catch { payload = null; }
      if (!response.ok) {
        const rawError = payload && typeof payload === "object" && !Array.isArray(payload)
          ? (payload as { error?: unknown }).error : null;
        let message = t.startFailed;
        if (typeof rawError === "string") {
          if (rawError === "FORBIDDEN") message = t.permissionStart;
          else if (rawError === "UNAUTHENTICATED") message = language === "ar" ? "يلزم تسجيل الدخول." : "Authentication is required.";
        } else if (rawError && typeof rawError === "object" && !Array.isArray(rawError)) {
          const localized = (rawError as Record<string, unknown>)[language];
          if (typeof localized === "string" && localized.trim()) message = localized;
        }
        setFeedback({ kind: "error", text: message });
        return;
      }
      setFeedback({ kind: "success", text: t.startSuccess });
      router.refresh();
    } catch {
      setFeedback({ kind: "error", text: t.startFailed });
    } finally { setBusy(false); }
  }

  async function submit(action: Action) {
    if (busy) return;
    if (action === "cancel" && !window.confirm(t.confirmCancel)) return;

    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/tournaments/${encodeURIComponent(tournamentId)}/lifecycle`, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-MT-Arena-CSRF": "1",
        },
        body: JSON.stringify({ action }),
      });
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
      setFeedback({ kind: "success", text: t.success });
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
          <p className="tournament-description">
            <strong>{t.current}:</strong> {t.statuses[status]}
          </p>
        </div>
      </div>

      <div className="tournament-admin-grid">
        <div className="tournament-field">
          <span className="tournament-label">{t.opens}</span>
          <p className="tournament-description">{formatDate(registrationOpensAt, language)}</p>
        </div>
        <div className="tournament-field">
          <span className="tournament-label">{t.closes}</span>
          <p className="tournament-description">{formatDate(registrationClosesAt, language)}</p>
        </div>
        <div className="tournament-field">
          <span className="tournament-label">{t.starts}</span>
          <p className="tournament-description">{formatDate(startsAt, language)}</p>
        </div>
        <div className="tournament-field">
          <span className="tournament-label">{t.capacity}</span>
          <p className="tournament-description" dir="ltr">{registeredEntries} / {capacity}</p>
        </div>
      </div>

      <div className="tournament-admin-toolbar">
        {canStartTournament && status === "REGISTRATION_CLOSED" && startDue ? (
          <button className="tournament-button tournament-button-primary" type="button" disabled={busy} onClick={() => void submitStart()}>
            {busy ? t.busy : t.start}
          </button>
        ) : null}
        {nextAction ? (
          <button
            className="tournament-button tournament-button-primary"
            type="button"
            disabled={busy}
            onClick={() => void submit(nextAction)}
          >
            {busy ? t.busy : t.actions[nextAction]}
          </button>
        ) : null}
        {canCancel ? (
          <button
            className="tournament-button"
            type="button"
            disabled={busy}
            onClick={() => void submit("cancel")}
          >
            {busy ? t.busy : t.actions.cancel}
          </button>
        ) : null}
      </div>

      {hint ? <p className="tournament-description" role="note">{hint}</p> : null}
      {showStartHint ? <p className="tournament-description" role="note">{!canStartTournament ? t.permissionStart : t.waitStart}</p> : null}
      {feedback ? (
        <div
          className={feedback.kind === "success" ? "tournament-review-state is-approved" : "tournament-review-state is-rejected"}
          role={feedback.kind === "success" ? "status" : "alert"}
        >
          {feedback.text}
        </div>
      ) : null}
    </section>
  );
}
