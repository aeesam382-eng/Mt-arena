"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";

type Language = "ar" | "en";
type ResolutionType = "NORMAL" | "WALKOVER" | "DISQUALIFICATION";
type MatchStatus = "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "BYE";
type ResultStatus = "PROPOSED" | "APPROVED";
type ParticipantSlot =
  | { kind: "ENTRY"; participant: { entryId: string; seed: number; displayName: string } }
  | { kind: "BYE" | "TBD" };

type ResultView = {
  resultId: string;
  status: ResultStatus;
  winnerEntryId: string;
  winnerDisplayName: string;
  resolutionType: ResolutionType;
  resolutionReason: string | null;
  entryAPoints: number | null;
  entryBPoints: number | null;
  submittedAt: string | Date;
  decidedAt: string | Date | null;
};

type AdminMatchView = {
  id: string;
  roundNumber: number;
  matchNumber: number;
  status: MatchStatus;
  slotA: ParticipantSlot;
  slotB: ParticipantSlot;
  winnerEntryId: string | null;
  winnerDisplayName: string | null;
  startedAt: string | Date | null;
  completedAt: string | Date | null;
  nextMatchId: string | null;
  nextSlot: number | null;
  proposedResult: ResultView | null;
  approvedResult: ResultView | null;
};

export type AdminTournamentBracketData = {
  tournamentId: string;
  rounds: Array<{ roundNumber: number; matches: AdminMatchView[] }>;
  champion: { winnerEntryId: string; winnerDisplayName: string; confirmedAt: string | Date } | null;
};

type Draft = {
  winnerEntryId: string;
  resolutionType: ResolutionType;
  resolutionReason: string;
  entryAPoints: string;
  entryBPoints: string;
  evidenceReference: string;
  correctionReason: string;
  rejectionReason: string;
};

type Copy = {
  eyebrow: string; title: string; description: string; champion: string; round: string; match: string;
  scheduled: string; inProgress: string; completed: string; bye: string; awaiting: string; automaticAdvance: string;
  winner: string; confirmedWinner: string; proposed: string; approved: string; resolution: string;
  normal: string; walkover: string; disqualification: string; reason: string; pointsA: string; pointsB: string;
  evidence: string; start: string; submit: string; approve: string; reject: string; correct: string;
  rejectionReason: string; correctionReason: string; busy: string; noBracket: string; noParticipants: string;
  validationWinner: string; validationPoints: string; validationHigher: string; validationResolutionReason: string;
  validationRejection: string; validationCorrection: string; validationEvidence: string; validationReasonLength: string;
  failed: string; success: string; unknown: string;
};

const COPY: Record<Language, Copy> = {
  en: {
    eyebrow: "MATCH RESULTS · ADMIN", title: "Tournament match results",
    description: "Manage match starts, proposed results, approvals, rejections, and corrections.",
    champion: "Tournament champion", round: "Round", match: "Match", scheduled: "Scheduled",
    inProgress: "In progress", completed: "Completed", bye: "BYE", awaiting: "Awaiting participant",
    automaticAdvance: "Automatic advance", winner: "Winner", confirmedWinner: "Confirmed winner",
    proposed: "Proposed result", approved: "Approved result", resolution: "Resolution type",
    normal: "Normal", walkover: "Walkover", disqualification: "Disqualification",
    reason: "Resolution reason", pointsA: "Participant A points", pointsB: "Participant B points",
    evidence: "Evidence reference (optional)", start: "Start match", submit: "Submit result",
    approve: "Approve result", reject: "Reject result", correct: "Correct approved result",
    rejectionReason: "Rejection reason", correctionReason: "Correction reason", busy: "Submitting…",
    noBracket: "No active tournament bracket is available.",
    noParticipants: "This match does not have two assigned participants.",
    validationWinner: "Choose the winner from the two actual match participants.",
    validationPoints: "Enter both scores as non-negative safe integers.",
    validationHigher: "For a normal result, the winner must have more points.",
    validationResolutionReason: "A resolution reason is required for walkover or disqualification.",
    validationRejection: "Enter a rejection reason (up to 500 characters).",
    validationCorrection: "Enter a correction reason (up to 500 characters).",
    validationEvidence: "The evidence reference must not exceed 4,000 characters.",
    validationReasonLength: "The reason must not exceed 500 characters.",
    failed: "The request could not be completed. Please try again.",
    success: "The action completed successfully.",
    unknown: "The server rejected the request. Refresh the page and try again.",
  },
  ar: {
    eyebrow: "نتائج المباريات · الإدارة", title: "إدارة نتائج مباريات البطولة",
    description: "إدارة بدء المباريات والنتائج المقترحة واعتمادها ورفضها وتصحيحها.",
    champion: "بطل البطولة", round: "الجولة", match: "المباراة", scheduled: "مجدولة",
    inProgress: "قيد التنفيذ", completed: "مكتملة", bye: "إعفاء", awaiting: "بانتظار تحديد المشارك",
    automaticAdvance: "تأهل تلقائي", winner: "الفائز", confirmedWinner: "الفائز المعتمد",
    proposed: "النتيجة المقترحة", approved: "النتيجة المعتمدة", resolution: "نوع الحسم",
    normal: "عادي", walkover: "انسحاب", disqualification: "استبعاد",
    reason: "سبب الحسم", pointsA: "نقاط المشارك أ", pointsB: "نقاط المشارك ب",
    evidence: "مرجع الإثبات (اختياري)", start: "بدء المباراة", submit: "إرسال النتيجة",
    approve: "اعتماد النتيجة", reject: "رفض النتيجة", correct: "تصحيح النتيجة المعتمدة",
    rejectionReason: "سبب الرفض", correctionReason: "سبب التصحيح", busy: "جارٍ الإرسال…",
    noBracket: "لا توجد شجرة بطولة نشطة متاحة.",
    noParticipants: "لم يتم تحديد مشاركين فعليين لهذه المباراة.",
    validationWinner: "اختر الفائز من المشاركين الفعليين في المباراة.",
    validationPoints: "أدخل نقاط الطرفين كعددين صحيحين غير سالبين.",
    validationHigher: "في النتيجة العادية يجب أن تكون نقاط الفائز أعلى.",
    validationResolutionReason: "سبب الحسم مطلوب في حالتي الانسحاب والاستبعاد.",
    validationRejection: "أدخل سبب الرفض (بحد أقصى 500 حرف).",
    validationCorrection: "أدخل سبب التصحيح (بحد أقصى 500 حرف).",
    validationEvidence: "يجب ألا يتجاوز مرجع الإثبات 4000 حرف.",
    validationReasonLength: "يجب ألا يتجاوز السبب 500 حرف.",
    failed: "تعذر إكمال الطلب. حاول مجدداً.",
    success: "تم تنفيذ الإجراء بنجاح.",
    unknown: "تعذر قبول الطلب. حدّث الصفحة ثم حاول مجدداً.",
  },
};

const SAFE_ERRORS: Record<string, keyof Copy> = {
  INVALID_CSRF_REQUEST: "unknown", INVALID_JSON_BODY: "unknown", INVALID_REQUEST_BODY: "unknown",
  REQUEST_TOO_LARGE: "unknown", UNEXPECTED_REQUEST_FIELD: "unknown", INVALID_ACTION: "unknown",
  INVALID_FIELD_TYPE: "unknown", REQUIRED_FIELD_INVALID: "unknown", OPTIONAL_FIELD_INVALID: "unknown",
  INVALID_TOURNAMENT_RESULT_RESOLUTION_TYPE: "unknown",
  INVALID_TOURNAMENT_RESULT_WINNER: "validationWinner",
  INVALID_TOURNAMENT_RESULT_POINTS: "validationPoints",
  TOURNAMENT_RESULT_POINTS_MUST_BE_PAIRED: "validationPoints",
  TOURNAMENT_RESULT_REASON_TOO_LONG: "validationReasonLength",
  TOURNAMENT_RESULT_RESOLUTION_REASON_REQUIRED: "validationResolutionReason",
  TOURNAMENT_RESULT_EVIDENCE_TOO_LONG: "validationEvidence",
  TOURNAMENT_RESULT_REJECTION_REASON_REQUIRED: "validationRejection",
  TOURNAMENT_RESULT_CORRECTION_REASON_REQUIRED: "validationCorrection",
  INVALID_TOURNAMENT_RESULTS_SCOPE: "unknown", TOURNAMENT_RESULTS_PERMISSION_DENIED: "unknown",
  TOURNAMENT_RESULTS_AUTHORIZATION_CHECK_FAILED: "failed", TOURNAMENT_MATCH_NOT_FOUND: "unknown",
  TOURNAMENT_MATCH_RESULT_NOT_FOUND: "unknown", TOURNAMENT_NOT_FOUND: "unknown",
  TOURNAMENT_RESULT_WINNER_NOT_IN_MATCH: "validationWinner",
  TOURNAMENT_RESULT_WINNER_MUST_HAVE_HIGHER_SCORE: "validationHigher",
  TOURNAMENT_MATCH_BYE_CANNOT_START: "unknown", TOURNAMENT_MATCH_BYE_CANNOT_ACCEPT_RESULT: "unknown",
  TOURNAMENT_MATCH_NOT_READY: "noParticipants", TOURNAMENT_MATCH_ALREADY_COMPLETED: "unknown",
  TOURNAMENT_MATCH_ALREADY_STARTED: "unknown", TOURNAMENT_MATCH_START_CONFLICT: "unknown",
  TOURNAMENT_MATCH_NOT_IN_PROGRESS: "unknown", TOURNAMENT_MATCH_RESULT_ALREADY_PENDING: "unknown",
  TOURNAMENT_MATCH_RESULT_NOT_PROPOSED: "unknown", TOURNAMENT_MATCH_RESULT_DECISION_CONFLICT: "unknown",
  TOURNAMENT_MATCH_COMPLETION_CONFLICT: "unknown", TOURNAMENT_MATCH_RESULT_NOT_CORRECTABLE: "unknown",
  TOURNAMENT_MATCH_RESULT_MATCH_STATE_INVALID: "unknown",
  TOURNAMENT_RESULT_CORRECTION_LOCKED_NEXT_MATCH_STARTED: "unknown",
  TOURNAMENT_RESULT_CORRECTION_LOCKED_CHAMPION_RESERVATION: "unknown",
  TOURNAMENT_RESULT_CORRECTION_LOCKED_REWARD_PAYOUT: "unknown",
  TOURNAMENT_CHAMPION_RECORD_INVALID: "unknown", TOURNAMENT_MATCH_RESULT_CORRECTION_CONFLICT: "unknown",
  RATE_LIMIT_EXCEEDED: "failed", SERVICE_UNAVAILABLE: "failed", UNAUTHENTICATED: "unknown",
  REQUEST_FAILED: "failed",
};

function participant(slot: ParticipantSlot) {
  return slot.kind === "ENTRY" ? slot.participant : null;
}

function statusLabel(status: MatchStatus, t: Copy) {
  if (status === "IN_PROGRESS") return t.inProgress;
  if (status === "COMPLETED") return t.completed;
  if (status === "BYE") return t.bye;
  return t.scheduled;
}

function emptyDraft(): Draft {
  return {
    winnerEntryId: "", resolutionType: "NORMAL", resolutionReason: "",
    entryAPoints: "", entryBPoints: "", evidenceReference: "",
    correctionReason: "", rejectionReason: "",
  };
}

function parsePoints(value: string): number | null {
  if (!/^(0|[1-9]\d*)$/.test(value.trim())) return null;
  const parsed = Number(value.trim());
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function resolutionLabel(type: ResolutionType, t: Copy) {
  if (type === "WALKOVER") return t.walkover;
  if (type === "DISQUALIFICATION") return t.disqualification;
  return t.normal;
}

function ResultDetails({ result, label, t }: { result: ResultView; label: string; t: Copy }) {
  return (
    <section className="tournament-review-state is-pending" aria-label={label}>
      <div style={{ minWidth: 0, width: "100%" }}>
        <p className="tournament-gold-text"><strong>{label}</strong></p>
        <p className="tournament-description"><strong>{t.winner}:</strong> {result.winnerDisplayName}</p>
        <p className="tournament-description"><strong>{t.resolution}:</strong> {resolutionLabel(result.resolutionType, t)}</p>
        <p className="tournament-description">
          <strong>{t.pointsA}:</strong> {result.entryAPoints ?? "—"}{" · "}
          <strong>{t.pointsB}:</strong> {result.entryBPoints ?? "—"}
        </p>
        {result.resolutionReason ? (
          <p className="tournament-description"><strong>{t.reason}:</strong> {result.resolutionReason}</p>
        ) : null}
      </div>
    </section>
  );
}

export default function AdminMatchResults({
  language,
  data,
}: {
  language: Language;
  data: AdminTournamentBracketData;
}) {
  const router = useRouter();
  const id = useId();
  const t = COPY[language === "ar" ? "ar" : "en"];
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busyMatchId, setBusyMatchId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notices, setNotices] = useState<Record<string, string>>({});

  const updateDraft = (matchId: string, field: keyof Draft, value: string) => {
    setDrafts((current) => ({
      ...current,
      [matchId]: { ...(current[matchId] ?? emptyDraft()), [field]: value },
    }));
    setErrors((current) => ({ ...current, [matchId]: "" }));
    setNotices((current) => ({ ...current, [matchId]: "" }));
  };

  async function post(matchId: string, body: Record<string, unknown>) {
    if (busyMatchId) return;
    setBusyMatchId(matchId);
    setErrors((current) => ({ ...current, [matchId]: "" }));
    setNotices((current) => ({ ...current, [matchId]: "" }));
    try {
      const response = await fetch("/api/admin/tournament-match-actions", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-MT-Arena-CSRF": "1",
        },
        body: JSON.stringify(body),
      });
      let payload: unknown = null;
      try { payload = await response.json(); } catch { payload = null; }
      if (!response.ok) {
        const code = payload && typeof payload === "object" && !Array.isArray(payload)
          ? (payload as { error?: unknown }).error
          : null;
        const safeKey = typeof code === "string" ? SAFE_ERRORS[code] : undefined;
        throw new Error(safeKey ? t[safeKey] : t.failed);
      }
      setNotices((current) => ({ ...current, [matchId]: t.success }));
      setDrafts((current) => ({ ...current, [matchId]: emptyDraft() }));
      router.refresh();
    } catch (caught) {
      setErrors((current) => ({
        ...current,
        [matchId]: caught instanceof Error && caught.message ? caught.message : t.failed,
      }));
    } finally {
      setBusyMatchId(null);
    }
  }

  function resultPayload(
    match: AdminMatchView,
    draft: Draft,
    action: "SUBMIT_RESULT" | "CORRECT_RESULT",
    resultId?: string,
  ): Record<string, unknown> | null {
    const a = participant(match.slotA);
    const b = participant(match.slotB);
    if (!a || !b || !draft.winnerEntryId ||
      (draft.winnerEntryId !== a.entryId && draft.winnerEntryId !== b.entryId)) {
      setErrors((current) => ({ ...current, [match.id]: t.validationWinner }));
      return null;
    }
    const pointsA = parsePoints(draft.entryAPoints);
    const pointsB = parsePoints(draft.entryBPoints);
    if (pointsA === null || pointsB === null) {
      setErrors((current) => ({ ...current, [match.id]: t.validationPoints }));
      return null;
    }
    if (draft.resolutionType === "NORMAL" &&
      (draft.winnerEntryId === a.entryId ? pointsA <= pointsB : pointsB <= pointsA)) {
      setErrors((current) => ({ ...current, [match.id]: t.validationHigher }));
      return null;
    }
    const resolutionReason = draft.resolutionReason.trim();
    const evidenceReference = draft.evidenceReference.trim();
    const correctionReason = draft.correctionReason.trim();
    if (draft.resolutionType !== "NORMAL" && !resolutionReason) {
      setErrors((current) => ({ ...current, [match.id]: t.validationResolutionReason }));
      return null;
    }
    if (resolutionReason.length > 500 || correctionReason.length > 500) {
      setErrors((current) => ({ ...current, [match.id]: t.validationReasonLength }));
      return null;
    }
    if (evidenceReference.length > 4000) {
      setErrors((current) => ({ ...current, [match.id]: t.validationEvidence }));
      return null;
    }
    if (action === "CORRECT_RESULT" && !correctionReason) {
      setErrors((current) => ({ ...current, [match.id]: t.validationCorrection }));
      return null;
    }
    return {
      action,
      ...(resultId ? { resultId } : { matchId: match.id }),
      winnerEntryId: draft.winnerEntryId,
      resolutionType: draft.resolutionType,
      ...(resolutionReason ? { resolutionReason } : {}),
      entryAPoints: pointsA,
      entryBPoints: pointsB,
      ...(evidenceReference ? { evidenceReference } : {}),
      ...(action === "CORRECT_RESULT" ? { correctionReason } : {}),
    };
  }

  const rounds = [...data.rounds].sort((a, b) => a.roundNumber - b.roundNumber);
  const hasMatches = rounds.some((round) => round.matches.length > 0);

  return (
    <section className="tournament-panel" dir={language === "ar" ? "rtl" : "ltr"} lang={language} aria-labelledby={id + "-title"}>
      <div className="tournament-panel-header">
        <div>
          <p className="tournament-eyebrow">{t.eyebrow}</p>
          <h2 id={id + "-title"} className="tournament-section-title">{t.title}</h2>
          <p className="tournament-description">{t.description}</p>
        </div>
      </div>
      <div className="tournament-panel-body">
        {data.champion ? (
          <div className="tournament-review-state is-approved" role="status">
            <div style={{ minWidth: 0, width: "100%" }}>
              <p className="tournament-gold-text"><strong>{t.champion}</strong></p>
              <p className="tournament-description">{data.champion.winnerDisplayName}</p>
            </div>
          </div>
        ) : null}
        {!hasMatches ? <p className="tournament-description">{t.noBracket}</p> : null}
        {rounds.map((round) => (
          <section className="tournament-form" key={round.roundNumber} aria-label={t.round + " " + round.roundNumber}>
            <h3 className="tournament-section-title">{t.round} {round.roundNumber}</h3>
            {[...round.matches].sort((a, b) => a.matchNumber - b.matchNumber).map((match) => {
              const a = participant(match.slotA);
              const b = participant(match.slotB);
              const draft = drafts[match.id] ?? emptyDraft();
              const busy = busyMatchId === match.id;
              const bothAssigned = Boolean(a && b);
              const canStart = match.status === "SCHEDULED" && bothAssigned;
              const canSubmit = match.status === "IN_PROGRESS" && bothAssigned && !match.proposedResult;
              const error = errors[match.id];
              const notice = notices[match.id];

              return (
                <article className="tournament-stat-card" key={match.id}>
                  <div className="tournament-panel-header">
                    <div>
                      <p className="tournament-eyebrow">{t.match} {match.matchNumber}</p>
                      <h4 className="tournament-section-title">
                        {a ? <>{a.seed}. {a.displayName}</> : match.slotA.kind === "BYE" ? t.automaticAdvance : t.awaiting}
                        {" · "}
                        {b ? <>{b.seed}. {b.displayName}</> : match.slotB.kind === "BYE" ? t.automaticAdvance : t.awaiting}
                      </h4>
                    </div>
                    <span className={"tournament-badge " + (
                      match.status === "IN_PROGRESS" ? "is-live" :
                      match.status === "COMPLETED" ? "is-completed" :
                      match.status === "BYE" ? "is-bye" : "is-scheduled"
                    )}>{statusLabel(match.status, t)}</span>
                  </div>
                  {match.winnerDisplayName ? (
                    <p className="tournament-description"><strong>{t.confirmedWinner}:</strong> {match.winnerDisplayName}</p>
                  ) : null}

                  {match.proposedResult ? (
                    <>
                      <ResultDetails result={match.proposedResult} label={t.proposed} t={t} />
                      <div className="tournament-admin-toolbar">
                        <button className="tournament-button tournament-button-primary" type="button" disabled={Boolean(busyMatchId)} onClick={() => void post(match.id, { action: "APPROVE_RESULT", resultId: match.proposedResult!.resultId })}>{t.approve}</button>
                        <button className="tournament-button" type="button" disabled={Boolean(busyMatchId)} onClick={() => {
                          const reason = window.prompt(t.rejectionReason) ?? "";
                          if (!reason.trim() || reason.trim().length > 500) {
                            setErrors((current) => ({ ...current, [match.id]: t.validationRejection }));
                            return;
                          }
                          void post(match.id, { action: "REJECT_RESULT", resultId: match.proposedResult!.resultId, rejectionReason: reason.trim() });
                        }}>{t.reject}</button>
                      </div>
                    </>
                  ) : null}

                  {match.approvedResult ? <ResultDetails result={match.approvedResult} label={t.approved} t={t} /> : null}

                  {canStart ? (
                    <div className="tournament-admin-toolbar">
                      <button className="tournament-button tournament-button-primary" type="button" disabled={Boolean(busyMatchId)} onClick={() => void post(match.id, { action: "START_MATCH", matchId: match.id })}>{busy ? t.busy : t.start}</button>
                    </div>
                  ) : null}

                  {(canSubmit || Boolean(match.approvedResult)) ? (
                    <div className="tournament-form">
                      <div className="tournament-field">
                        <label className="tournament-label">{t.winner}</label>
                        <select className="tournament-select" value={draft.winnerEntryId} disabled={Boolean(busyMatchId)} onChange={(event) => updateDraft(match.id, "winnerEntryId", event.target.value)}>
                          <option value="">—</option>
                          {a ? <option value={a.entryId}>{a.displayName}</option> : null}
                          {b ? <option value={b.entryId}>{b.displayName}</option> : null}
                        </select>
                      </div>
                      <div className="tournament-field">
                        <label className="tournament-label">{t.resolution}</label>
                        <select className="tournament-select" value={draft.resolutionType} disabled={Boolean(busyMatchId)} onChange={(event) => updateDraft(match.id, "resolutionType", event.target.value as ResolutionType)}>
                          <option value="NORMAL">{t.normal}</option>
                          <option value="WALKOVER">{t.walkover}</option>
                          <option value="DISQUALIFICATION">{t.disqualification}</option>
                        </select>
                      </div>
                      <div className="tournament-admin-grid">
                        <div className="tournament-field">
                          <label className="tournament-label">{t.pointsA}</label>
                          <input className="tournament-input" inputMode="numeric" value={draft.entryAPoints} disabled={Boolean(busyMatchId)} onChange={(event) => updateDraft(match.id, "entryAPoints", event.target.value)} />
                        </div>
                        <div className="tournament-field">
                          <label className="tournament-label">{t.pointsB}</label>
                          <input className="tournament-input" inputMode="numeric" value={draft.entryBPoints} disabled={Boolean(busyMatchId)} onChange={(event) => updateDraft(match.id, "entryBPoints", event.target.value)} />
                        </div>
                      </div>
                      <div className="tournament-field">
                        <label className="tournament-label">{t.reason}</label>
                        <textarea className="tournament-textarea" rows={2} maxLength={500} value={draft.resolutionReason} disabled={Boolean(busyMatchId)} onChange={(event) => updateDraft(match.id, "resolutionReason", event.target.value)} />
                      </div>
                      <div className="tournament-field">
                        <label className="tournament-label">{t.evidence}</label>
                        <input className="tournament-input" maxLength={4000} value={draft.evidenceReference} disabled={Boolean(busyMatchId)} onChange={(event) => updateDraft(match.id, "evidenceReference", event.target.value)} />
                      </div>
                      {match.approvedResult ? (
                        <div className="tournament-field">
                          <label className="tournament-label">{t.correctionReason}</label>
                          <textarea className="tournament-textarea" rows={2} maxLength={500} value={draft.correctionReason} disabled={Boolean(busyMatchId)} onChange={(event) => updateDraft(match.id, "correctionReason", event.target.value)} />
                        </div>
                      ) : null}
                      <div className="tournament-admin-toolbar">
                        <button className="tournament-button tournament-button-primary" type="button" disabled={Boolean(busyMatchId)} onClick={() => {
                          const body = resultPayload(match, draft, match.approvedResult ? "CORRECT_RESULT" : "SUBMIT_RESULT", match.approvedResult?.resultId);
                          if (body) void post(match.id, body);
                        }}>{busy ? t.busy : match.approvedResult ? t.correct : t.submit}</button>
                      </div>
                    </div>
                  ) : null}
                  {error ? <div className="tournament-review-state is-rejected" role="alert">{error}</div> : null}
                  {notice ? <div className="tournament-review-state is-approved" role="status">{notice}</div> : null}
                </article>
              );
            })}
          </section>
        ))}
      </div>
    </section>
  );
}
