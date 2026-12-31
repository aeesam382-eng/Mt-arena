"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Language = "ar" | "en";
type TournamentFormat = "SOLO" | "TEAM";
type CommunityOption = { id: string; name: string };
type TournamentEditValues = {
  communityId: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  rulesEn: string | null;
  rulesAr: string | null;
  format: TournamentFormat;
  teamSize: number | null;
  capacity: number;
  registrationOpensAt: string | Date | null;
  registrationClosesAt: string | Date;
  startsAt: string | Date;
  endsAt: string | Date | null;
};
type Props = {
  language: Language;
  tournamentId: string;
  values: TournamentEditValues;
  status: string;
  communities: CommunityOption[];
  participantCount: number;
};

type Draft = {
  communityId: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  rulesEn: string;
  rulesAr: string;
  format: TournamentFormat;
  teamSize: string;
  capacity: string;
  registrationOpensAt: string;
  registrationClosesAt: string;
  startsAt: string;
  endsAt: string;
};

const COPY = {
  en: {
    title: "Edit tournament", community: "Community", choose: "Choose a community",
    titleEn: "Title (English)", titleAr: "Title (Arabic)",
    descriptionEn: "Description (English)", descriptionAr: "Description (Arabic)",
    rulesEn: "Rules (English)", rulesAr: "Rules (Arabic)", format: "Format",
    solo: "SOLO — seats", team: "TEAM — teams", teamSize: "Team size",
    capacity: "Capacity", opens: "Registration opens", closes: "Registration closes",
    starts: "Starts at", ends: "Ends at (optional)", save: "Save changes",
    saving: "Saving…", success: "Tournament updated successfully.",
    failed: "The tournament could not be updated. Please try again.",
    required: "Complete the community, both titles, and both descriptions.",
    capacityInvalid: "Capacity must be a positive whole number.",
    teamSizeInvalid: "Team size must be a whole number of at least 2.",
    dateInvalid: "Enter valid registration and tournament dates.",
    dateOrder: "Dates must follow: registration opens, registration closes, start, then end.",
    structureLocked: "Tournament structure is locked; these fields cannot be changed.",
    datesLocked: "Tournament dates are locked; these fields cannot be changed.",
    terminal: "Completed or cancelled tournaments cannot be edited.",
    communityError: "The selected community was not found.",
  },
  ar: {
    title: "تعديل البطولة", community: "المجتمع", choose: "اختر المجتمع",
    titleEn: "العنوان بالإنجليزية", titleAr: "العنوان بالعربية",
    descriptionEn: "الوصف بالإنجليزية", descriptionAr: "الوصف بالعربية",
    rulesEn: "القواعد بالإنجليزية", rulesAr: "القواعد بالعربية", format: "النمط",
    solo: "فردي — مقاعد", team: "فرق — عدد الفرق", teamSize: "حجم الفريق",
    capacity: "السعة", opens: "فتح التسجيل", closes: "إغلاق التسجيل",
    starts: "موعد البداية", ends: "موعد النهاية (اختياري)", save: "حفظ التعديلات",
    saving: "جارٍ الحفظ…", success: "تم تحديث البطولة بنجاح.",
    failed: "تعذر تحديث البطولة. حاول مجدداً.",
    required: "أكمل المجتمع والعنوانين والوصفين.",
    capacityInvalid: "يجب أن تكون السعة عدداً صحيحاً موجباً.",
    teamSizeInvalid: "يجب أن يكون حجم الفريق عدداً صحيحاً لا يقل عن 2.",
    dateInvalid: "أدخل مواعيد تسجيل وبطولة صحيحة.",
    dateOrder: "يجب أن يكون الترتيب: فتح التسجيل ثم إغلاقه ثم البداية ثم النهاية.",
    structureLocked: "بنية البطولة مقفلة؛ لا يمكن تغيير هذه الحقول.",
    datesLocked: "مواعيد البطولة مقفلة؛ لا يمكن تغيير هذه الحقول.",
    terminal: "لا يمكن تعديل بطولة مكتملة أو ملغاة.",
    communityError: "المجتمع المحدد غير موجود.",
  },
} satisfies Record<Language, Record<string, string>>;

function toLocalDateTime(value: string | Date | null | undefined): string {
  if (value === null || value === undefined) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function toIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function initialDraft(values: TournamentEditValues): Draft {
  return {
    communityId: values.communityId,
    titleEn: values.titleEn,
    titleAr: values.titleAr,
    descriptionEn: values.descriptionEn,
    descriptionAr: values.descriptionAr,
    rulesEn: values.rulesEn ?? "",
    rulesAr: values.rulesAr ?? "",
    format: values.format,
    teamSize: values.teamSize === null ? "" : String(values.teamSize),
    capacity: String(values.capacity),
    registrationOpensAt: toLocalDateTime(values.registrationOpensAt),
    registrationClosesAt: toLocalDateTime(values.registrationClosesAt),
    startsAt: toLocalDateTime(values.startsAt),
    endsAt: toLocalDateTime(values.endsAt),
  };
}

function serverMessage(payload: unknown, language: Language, fallback: string): string {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return fallback;
  const message = (payload as { message?: unknown }).message;
  if (message && typeof message === "object" && !Array.isArray(message)) {
    const localized = (message as Record<string, unknown>)[language];
    if (typeof localized === "string" && localized.trim()) return localized;
  }
  return fallback;
}

export default function AdminTournamentEditForm({
  language,
  tournamentId,
  values,
  status,
  communities,
  participantCount,
}: Props) {
  const router = useRouter();
  const t = COPY[language];
  const [draft, setDraft] = useState<Draft>(() => initialDraft(values));
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const terminal = status === "COMPLETED" || status === "CANCELLED";
  const structureLocked =
    !["DRAFT", "PUBLISHED", "REGISTRATION_OPEN"].includes(status) ||
    (status !== "DRAFT" && participantCount > 0);
  const now = Date.now();
  const registrationClosesMs = new Date(values.registrationClosesAt).getTime();
  const startsMs = new Date(values.startsAt).getTime();
  const datesLocked =
    status === "REGISTRATION_CLOSED" ||
    status === "IN_PROGRESS" ||
    (status !== "DRAFT" && (registrationClosesMs <= now || startsMs <= now));
  const disabled = terminal || busy;

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setFeedback(null);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;

    const titleEn = draft.titleEn.trim();
    const titleAr = draft.titleAr.trim();
    const descriptionEn = draft.descriptionEn.trim();
    const descriptionAr = draft.descriptionAr.trim();
    if (!draft.communityId.trim() || !titleEn || !titleAr || !descriptionEn || !descriptionAr) {
      setFeedback({ kind: "error", text: t.required });
      return;
    }

    const capacity = Number(draft.capacity);
    if (!Number.isInteger(capacity) || capacity <= 0) {
      setFeedback({ kind: "error", text: t.capacityInvalid });
      return;
    }

    const teamSize = draft.teamSize.trim() === "" ? null : Number(draft.teamSize);
    if (draft.format === "TEAM" && (!Number.isInteger(teamSize) || (teamSize ?? 0) < 2)) {
      setFeedback({ kind: "error", text: t.teamSizeInvalid });
      return;
    }

    const registrationOpensAt = draft.registrationOpensAt ? toIso(draft.registrationOpensAt) : null;
    const registrationClosesAt = toIso(draft.registrationClosesAt);
    const startsAt = toIso(draft.startsAt);
    const endsAt = draft.endsAt ? toIso(draft.endsAt) : null;
    if ((draft.registrationOpensAt && !registrationOpensAt) || !registrationClosesAt || !startsAt || (draft.endsAt && !endsAt)) {
      setFeedback({ kind: "error", text: t.dateInvalid });
      return;
    }

    const opensMs = registrationOpensAt ? Date.parse(registrationOpensAt) : null;
    const closesMs = Date.parse(registrationClosesAt);
    const startsAtMs = Date.parse(startsAt);
    const endsAtMs = endsAt ? Date.parse(endsAt) : null;
    if (
      (opensMs !== null && opensMs >= closesMs) ||
      closesMs >= startsAtMs ||
      (endsAtMs !== null && startsAtMs >= endsAtMs)
    ) {
      setFeedback({ kind: "error", text: t.dateOrder });
      return;
    }

    const body = {
      communityId: draft.communityId.trim(),
      titleEn,
      titleAr,
      descriptionEn,
      descriptionAr,
      rulesEn: draft.rulesEn.trim() || null,
      rulesAr: draft.rulesAr.trim() || null,
      format: draft.format,
      teamSize: draft.format === "TEAM" ? teamSize : null,
      capacity,
      registrationOpensAt,
      registrationClosesAt,
      startsAt,
      endsAt,
    };

    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/tournaments/${encodeURIComponent(tournamentId)}`, {
        method: "PUT",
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
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      if (!response.ok) {
        setFeedback({ kind: "error", text: serverMessage(payload, language, t.failed) });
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
          <p className="tournament-eyebrow">MT ARENA · ADMIN</p>
          <h2 className="tournament-section-title">{t.title}</h2>
          {terminal ? <p className="tournament-description">{t.terminal}</p> : null}
        </div>
      </div>
      <form className="tournament-form" onSubmit={submit} noValidate>
        <div className="tournament-admin-grid">
          <div className="tournament-field">
            <label className="tournament-label" htmlFor="edit-community">{t.community}</label>
            <select id="edit-community" className="tournament-select" value={draft.communityId} disabled={disabled || structureLocked} onChange={(event) => update("communityId", event.target.value)}>
              <option value="">{t.choose}</option>
              {communities.map((community) => <option key={community.id} value={community.id}>{community.name}</option>)}
            </select>
          </div>
          {([
            ["titleEn", t.titleEn, "input"],
            ["titleAr", t.titleAr, "input"],
            ["descriptionEn", t.descriptionEn, "textarea"],
            ["descriptionAr", t.descriptionAr, "textarea"],
            ["rulesEn", t.rulesEn, "textarea"],
            ["rulesAr", t.rulesAr, "textarea"],
          ] as const).map(([key, label, kind]) => (
            <div className="tournament-field" key={key}>
              <label className="tournament-label" htmlFor={`edit-${key}`}>{label}</label>
              {kind === "textarea" ? (
                <textarea id={`edit-${key}`} className="tournament-textarea" rows={3} maxLength={5000} value={draft[key]} disabled={disabled} onChange={(event) => update(key, event.target.value)} />
              ) : (
                <input id={`edit-${key}`} className="tournament-input" maxLength={120} value={draft[key]} disabled={disabled} onChange={(event) => update(key, event.target.value)} />
              )}
            </div>
          ))}
          <div className="tournament-field">
            <label className="tournament-label" htmlFor="edit-format">{t.format}</label>
            <select id="edit-format" className="tournament-select" value={draft.format} disabled={disabled || structureLocked} onChange={(event) => update("format", event.target.value as TournamentFormat)}>
              <option value="SOLO">{t.solo}</option>
              <option value="TEAM">{t.team}</option>
            </select>
          </div>
          {draft.format === "TEAM" ? (
            <div className="tournament-field">
              <label className="tournament-label" htmlFor="edit-team-size">{t.teamSize}</label>
              <input id="edit-team-size" className="tournament-input" type="number" min={2} step={1} value={draft.teamSize} disabled={disabled || structureLocked} onChange={(event) => update("teamSize", event.target.value)} />
            </div>
          ) : null}
          <div className="tournament-field">
            <label className="tournament-label" htmlFor="edit-capacity">{t.capacity}</label>
            <input id="edit-capacity" className="tournament-input" type="number" min={1} step={1} value={draft.capacity} disabled={disabled || structureLocked} onChange={(event) => update("capacity", event.target.value)} />
          </div>
          {([
            ["registrationOpensAt", t.opens],
            ["registrationClosesAt", t.closes],
            ["startsAt", t.starts],
            ["endsAt", t.ends],
          ] as const).map(([key, label]) => (
            <div className="tournament-field" key={key}>
              <label className="tournament-label" htmlFor={`edit-${key}`}>{label}</label>
              <input id={`edit-${key}`} className="tournament-input" type="datetime-local" value={draft[key]} disabled={disabled || datesLocked} onChange={(event) => update(key, event.target.value)} />
            </div>
          ))}
        </div>
        {structureLocked ? <p className="tournament-description" role="note">{t.structureLocked}</p> : null}
        {datesLocked ? <p className="tournament-description" role="note">{t.datesLocked}</p> : null}
        <div className="tournament-admin-toolbar">
          <button className="tournament-button tournament-button-primary" type="submit" disabled={disabled}>
            {busy ? t.saving : t.save}
          </button>
        </div>
        {feedback ? (
          <div className={feedback.kind === "success" ? "tournament-review-state is-approved" : "tournament-review-state is-rejected"} role={feedback.kind === "success" ? "status" : "alert"}>
            {feedback.text}
          </div>
        ) : null}
      </form>
    </section>
  );
}
