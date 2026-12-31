"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  entryId: string;
  status: "REGISTERED" | "PENDING_ROSTER" | "DISQUALIFIED" | "WITHDRAWN";
  language: "ar" | "en";
};

export function TournamentEntryAction({ entryId, status, language }: Props) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ar = language === "ar";
  const eligible = status === "REGISTERED" || status === "PENDING_ROSTER";

  async function submit(action: "DISQUALIFY" | "REINSTATE") {
    setError("");
    if (action === "DISQUALIFY" && !reason.trim()) {
      setError(ar ? "يرجى إدخال سبب الاستبعاد." : "Enter a disqualification reason.");
      return;
    }
    if (action === "REINSTATE" && !window.confirm(ar ? "هل تريد إعادة المشاركة؟" : "Reinstate this entry?")) return;

    setBusy(true);
    try {
      const response = await fetch(`/api/admin/tournament-entries/${encodeURIComponent(entryId)}/status`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-mt-arena-csrf": "1",
        },
        body: JSON.stringify(action === "DISQUALIFY" ? { action, reason: reason.trim() } : { action }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const code = typeof payload?.error === "string" ? payload.error : "REQUEST_FAILED";
        const messages: Record<string, { ar: string; en: string }> = {
          FORBIDDEN: { ar: "ليست لديك صلاحية تنفيذ هذا الإجراء.", en: "You are not allowed to perform this action." },
          TOURNAMENT_CAPACITY_FULL: { ar: "لا توجد سعة متاحة لإعادة المشاركة.", en: "There is no available capacity to reinstate this entry." },
          TOURNAMENT_REINSTATEMENT_CLOSED: { ar: "لا يمكن إعادة المشاركة بعد بدء البطولة أو إلغائها أو انتهائها.", en: "This tournament no longer allows reinstatement." },
          TOURNAMENT_ENTRY_REINSTATEMENT_HISTORY_INVALID: { ar: "تعذر التحقق من سجل الاستبعاد؛ لم يُجر أي تغيير.", en: "The disqualification history could not be verified; no change was made." },
        };
        throw new Error(messages[code]?.[language] ?? (ar ? "تعذر تنفيذ الإجراء. حاول مجدداً." : "The action failed. Please try again."));
      }
      setReason("");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : (ar ? "حدث خطأ غير متوقع." : "An unexpected error occurred."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div dir={ar ? "rtl" : "ltr"} style={{ marginTop: 14, display: "grid", gap: 8 }}>
      {eligible ? (
        <>
          <label style={{ color: "#d8deea", fontSize: 13 }}>
            {ar ? "سبب الاستبعاد" : "Disqualification reason"}
          </label>
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            rows={3}
            required
            disabled={busy}
            style={{ width: "100%", boxSizing: "border-box", padding: 10, borderRadius: 8, border: "1px solid #d4af3777", background: "#0a0a0c", color: "#f5f7fc", resize: "vertical" }}
          />
          <button
            type="button"
            disabled={busy || !reason.trim()}
            onClick={() => void submit("DISQUALIFY")}
            style={{ justifySelf: "start", border: "1px solid #d4af37", borderRadius: 8, padding: "9px 14px", background: "#d4af37", color: "#111", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}
          >
            {busy ? (ar ? "جارٍ التنفيذ..." : "Processing...") : (ar ? "استبعاد المشاركة" : "Disqualify entry")}
          </button>
        </>
      ) : status === "DISQUALIFIED" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void submit("REINSTATE")}
          style={{ justifySelf: "start", border: "1px solid #d4af37", borderRadius: 8, padding: "9px 14px", background: "transparent", color: "#f5d76e", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}
        >
          {busy ? (ar ? "جارٍ التنفيذ..." : "Processing...") : (ar ? "إعادة المشاركة" : "Reinstate entry")}
        </button>
      ) : null}
      {error && <p role="alert" style={{ color: "#ff8f8f", margin: 0, fontSize: 13 }}>{error}</p>}
    </div>
  );
}
