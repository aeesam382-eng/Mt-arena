"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";

export type TournamentBracketAdminActionsProps = {
  tournamentId: string;
  language: "ar" | "en";
  hasActiveBracket: boolean;
  canGenerate: boolean;
  canRegenerate: boolean;
  disabledReason?: {
    ar: string;
    en: string;
  } | null;
};

type BracketOperationResult = {
  status: "GENERATED" | "REGENERATED";
  version: number;
  entryCount: number;
  roundCount: number;
  matchCount: number;
  byeCount: number;
};

type ApiErrorPayload = {
  error?: unknown;
  message?: {
    ar?: unknown;
    en?: unknown;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOperationResult(value: unknown): value is BracketOperationResult {
  if (!isRecord(value)) return false;

  return (
    (value.status === "GENERATED" || value.status === "REGENERATED") &&
    Number.isInteger(value.version) &&
    Number.isInteger(value.entryCount) &&
    Number.isInteger(value.roundCount) &&
    Number.isInteger(value.matchCount) &&
    Number.isInteger(value.byeCount) &&
    Number(value.version) > 0 &&
    Number(value.entryCount) >= 0 &&
    Number(value.roundCount) >= 0 &&
    Number(value.matchCount) >= 0 &&
    Number(value.byeCount) >= 0
  );
}

export function TournamentBracketAdminActions({
  tournamentId,
  language,
  hasActiveBracket,
  canGenerate,
  canRegenerate,
  disabledReason,
}: TournamentBracketAdminActionsProps) {
  const router = useRouter();
  const id = useId();
  const titleId = `${id}-title`;
  const reasonId = `${id}-reason`;
  const reasonHelpId = `${id}-reason-help`;
  const ar = language === "ar";

  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] =
    useState<BracketOperationResult | null>(null);

  const regenerationReason = reason.trim();
  const reasonValid =
    regenerationReason.length > 0 &&
    regenerationReason.length <= 500;

  const allowed = hasActiveBracket
    ? canRegenerate
    : canGenerate;

  const disabledMessage =
    disabledReason?.[language] ??
    (ar
      ? "هذا الإجراء غير متاح حالياً."
      : "This operation is not currently available.");

  const labels = {
    eyebrow: ar ? "إدارة البراكت" : "BRACKET MANAGEMENT",
    title: ar ? "توليد شجرة البطولة" : "Tournament bracket generation",
    description: ar
      ? "إنشاء مسار المواجهات للمشاركات المؤهلة، مع الاحتفاظ بسجل النسخ."
      : "Create the tournament match path for eligible entries while preserving version history.",
    active: ar ? "توجد نسخة نشطة" : "An active version exists",
    absent: ar ? "لا توجد نسخة نشطة" : "No active version",
    generate: ar ? "توليد البراكت" : "Generate bracket",
    regenerate: ar ? "إعادة توليد البراكت" : "Regenerate bracket",
    reason: ar ? "سبب إعادة التوليد" : "Regeneration reason",
    reasonHelp: ar
      ? "السبب إلزامي، بحد أقصى 500 حرف."
      : "A reason is required, up to 500 characters.",
    confirmation: ar
      ? "تأكيد إعادة توليد البراكت؟\n\nسيتم حفظ النسخة الحالية في سجل التاريخ ولن تُحذف.\n\nلا يمكن إعادة التوليد بعد بدء البطولة أو بدء أي مباراة."
      : "Confirm bracket regeneration?\n\nThe current version will be preserved in history and will not be deleted.\n\nRegeneration is locked once the tournament or any match has started.",
    generating: ar ? "جارٍ التوليد..." : "Generating...",
    regenerating: ar ? "جارٍ إعادة التوليد..." : "Regenerating...",
    generated: ar ? "تم توليد البراكت بنجاح" : "Bracket generated successfully",
    regenerated: ar
      ? "تمت إعادة توليد البراكت بنجاح"
      : "Bracket regenerated successfully",
    version: ar ? "رقم النسخة" : "Version",
    entries: ar ? "المشاركات" : "Entries",
    rounds: ar ? "الجولات" : "Rounds",
    matches: ar ? "المباريات" : "Matches",
    byes: "BYE",
    invalidReason: ar
      ? "أدخل سبباً لا يتجاوز 500 حرف."
      : "Enter a reason of no more than 500 characters.",
    genericError: ar
      ? "تعذر إتمام العملية. حاول مجدداً."
      : "The operation could not be completed. Please try again.",
  };

  async function submit() {
    if (busy) return;

    if (hasActiveBracket && !reasonValid) {
      setError(labels.invalidReason);
      return;
    }

    if (!allowed) return;

    if (
      hasActiveBracket &&
      !window.confirm(labels.confirmation)
    ) {
      return;
    }

    setError("");
    setSuccess(null);
    setBusy(true);

    try {
      const response = await fetch(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/bracket`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-mt-arena-csrf": "1",
          },
          body: JSON.stringify(
            hasActiveBracket
              ? { reason: regenerationReason }
              : {},
          ),
        },
      );

      const payload: unknown = await response
        .json()
        .catch(() => null);

      if (!response.ok) {
        const apiError = isRecord(payload)
          ? (payload as ApiErrorPayload)
          : null;

        const localizedMessage =
          apiError?.message?.[language];

        if (
          typeof localizedMessage === "string" &&
          localizedMessage.trim()
        ) {
          throw new Error(localizedMessage);
        }

        throw new Error(labels.genericError);
      }

      if (!isOperationResult(payload)) {
        throw new Error(labels.genericError);
      }

      setSuccess(payload);
      setError("");

      if (payload.status === "REGENERATED") {
        setReason("");
      }

      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : labels.genericError,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="tournament-panel"
      dir={ar ? "rtl" : "ltr"}
      lang={language}
      aria-labelledby={titleId}
    >
      <div className="tournament-panel-header">
        <div>
          <p className="tournament-eyebrow">{labels.eyebrow}</p>
          <h2
            id={titleId}
            className="tournament-section-title"
          >
            {labels.title}
          </h2>
          <p className="tournament-description">
            {labels.description}
          </p>
        </div>

        <span
          className={`tournament-badge ${
            hasActiveBracket
              ? "tournament-badge-open"
              : "tournament-badge-upcoming"
          }`}
        >
          <span aria-hidden="true">
            {hasActiveBracket ? "●" : "○"}
          </span>
          {hasActiveBracket ? labels.active : labels.absent}
        </span>
      </div>

      <div className="tournament-panel-body">
        {hasActiveBracket && (
          <div className="tournament-form">
            <div className="tournament-field">
              <label
                className="tournament-label"
                htmlFor={reasonId}
              >
                {labels.reason}
                <span className="tournament-required" aria-hidden="true">
                  {" "}*
                </span>
              </label>

              <textarea
                id={reasonId}
                className="tournament-textarea"
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  setError("");
                  setSuccess(null);
                }}
                maxLength={500}
                rows={4}
                required
                disabled={busy}
                aria-invalid={Boolean(error)}
                aria-describedby={reasonHelpId}
              />

              <p
                id={reasonHelpId}
                className="tournament-help"
              >
                {labels.reasonHelp}{" "}
                <span dir="ltr">
                  {reason.length}/500
                </span>
              </p>
            </div>

            <div className="tournament-review-state is-pending">
              <span aria-hidden="true">!</span>
              <p className="tournament-description">
                {labels.confirmation.split("\n\n").slice(1).join(" ")}
              </p>
            </div>
          </div>
        )}

        {!allowed && (
          <div
            className="tournament-review-state is-pending"
            role="status"
          >
            <span aria-hidden="true">!</span>
            <p className="tournament-description">
              {disabledMessage}
            </p>
          </div>
        )}

        <div className="tournament-admin-toolbar">
          <button
            className={[
              "tournament-button",
              "tournament-button-primary",
              busy ? "is-loading" : "",
              !allowed || busy ? "is-disabled" : "",
            ].filter(Boolean).join(" ")}
            type="button"
            disabled={
              busy ||
              !allowed ||
              (hasActiveBracket && !reasonValid)
            }
            onClick={() => void submit()}
            aria-busy={busy}
          >
            {busy
              ? hasActiveBracket
                ? labels.regenerating
                : labels.generating
              : hasActiveBracket
                ? labels.regenerate
                : labels.generate}
          </button>
        </div>

        {error && (
          <div
            className="tournament-review-state is-rejected"
            role="alert"
            aria-live="assertive"
            style={{ marginTop: 14 }}
          >
            <span aria-hidden="true">!</span>
            <p
              className="tournament-description"
              style={{ overflowWrap: "anywhere", margin: 0 }}
            >
              {error}
            </p>
          </div>
        )}

        {success && (
          <div
            className="tournament-review-state is-approved"
            role="status"
            aria-live="polite"
            style={{ marginTop: 14 }}
          >
            <div style={{ minWidth: 0, width: "100%" }}>
              <p className="tournament-gold-text">
                <strong>
                  {success.status === "GENERATED"
                    ? labels.generated
                    : labels.regenerated}
                </strong>
              </p>

              <div className="tournament-admin-grid">
                {[
                  [labels.version, success.version],
                  [labels.entries, success.entryCount],
                  [labels.rounds, success.roundCount],
                  [labels.matches, success.matchCount],
                  [labels.byes, success.byeCount],
                ].map(([label, value]) => (
                  <article
                    className="tournament-stat-card"
                    key={String(label)}
                  >
                    <span className="tournament-stat-label">
                      {label}
                    </span>
                    <strong className="tournament-stat-value">
                      {value}
                    </strong>
                  </article>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
