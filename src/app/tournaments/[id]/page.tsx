import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-session";
import { getRequestLanguage } from "@/lib/request-language";
import { prisma } from "@/lib/prisma";
import { getTournamentRegistrationState } from "@/lib/tournaments/registration-service";
import TournamentBracketView from "@/components/tournaments/tournament-bracket-view";
import { readTournamentBracket } from "@/lib/tournaments/bracket-read-service";

export const dynamic = "force-dynamic";

type RewardValue = string | number | boolean | null | RewardValue[] | { [key: string]: RewardValue };

function rewardLines(value: RewardValue, language: "en" | "ar"): string[] {
  const labels: Record<string, { en: string; ar: string }> = {
    title: { en: "Reward", ar: "الجائزة" },
    name: { en: "Name", ar: "الاسم" },
    place: { en: "Place", ar: "المركز" },
    rank: { en: "Rank", ar: "الترتيب" },
    amount: { en: "Amount", ar: "القيمة" },
    points: { en: "Points", ar: "النقاط" },
    currency: { en: "Currency", ar: "العملة" },
    type: { en: "Type", ar: "النوع" },
    description: { en: "Details", ar: "التفاصيل" },
    position: { en: "Position", ar: "المركز" },
  };
  const lines: string[] = [];
  const visit = (item: RewardValue, key?: string) => {
    if (item === null || typeof item === "boolean") return;
    if (Array.isArray(item)) {
      item.forEach((child) => visit(child, key));
      return;
    }
    if (typeof item === "object") {
      Object.entries(item).forEach(([childKey, child]) => {
        if (!["id", "createdAt", "updatedAt"].includes(childKey)) visit(child, childKey);
      });
      return;
    }
    const label = key ? (labels[key] ?? { en: key.replace(/([A-Z])/g, " $1"), ar: key.replace(/([A-Z])/g, " $1") })[language] : "";
    lines.push(label ? `${label}: ${String(item)}` : String(item));
  };
  visit(value);
  return [...new Set(lines)];
}

export default async function TournamentDetailsPage({ params }: { params: { id: string } }) {
  const [language, user] = await Promise.all([getRequestLanguage(), getCurrentUser()]);
  const isArabic = language === "ar";
  const locale = isArabic ? "ar" : "en";
  const copy = isArabic
    ? {
        back: "العودة إلى البطولات", status: "الحالة", schedule: "المواعيد", opens: "يفتح التسجيل",
        closes: "إغلاق التسجيل", starts: "بداية البطولة", ends: "النهاية", prizes: "الجوائز",
        rules: "القواعد", participants: "المشاركون", teams: "الفرق", capacity: "السعة",
        registered: "مسجل", entries: "المشاركات", remaining: "المقاعد المتبقية", format: "النمط", teamSize: "حجم الفريق", pending: "قيد اكتمال الفريق", invited: "لديك دعوة إلى هذا الفريق",
        notJoined: "لم تسجل في هذه البطولة", manage: "إدارة المشاركة", signIn: "سجّل الدخول للمشاركة",
        disqualified: "تم استبعاد مشاركتك", disqualificationReason: "سبب الاستبعاد",
        upcoming: "قريباً", open: "التسجيل مفتوح", full: "اكتمل العدد", closed: "التسجيل مغلق",
        inProgress: "جارية", completed: "مكتملة", cancelled: "ملغاة", published: "منشورة",
        captain: "قائد", member: "عضو", noRules: "لم تُضف قواعد بعد.", noPrizes: "لم تُعلن جوائز لهذه البطولة بعد.",
        noParticipants: "لا يوجد مشاركون مسجلون بعد.", solo: "فردي", team: "فرق",
        bracket: "براكت البطولة",
        bracketUnavailable: "تعذر تحميل البراكت حالياً. يرجى المحاولة لاحقاً.",
      }
    : {
        back: "Back to tournaments", status: "Status", schedule: "Schedule", opens: "Registration opens",
        closes: "Registration closes", starts: "Tournament starts", ends: "Ends", prizes: "Prizes",
        rules: "Rules", participants: "Participants", teams: "Teams", capacity: "Capacity",
        registered: "Registered", entries: "Entries", remaining: "Remaining slots", format: "Format", teamSize: "Team size", pending: "Team roster pending", invited: "You have been invited to this team",
        notJoined: "You are not registered for this tournament", manage: "Manage participation", signIn: "Sign in to participate",
        disqualified: "Your entry has been disqualified", disqualificationReason: "Disqualification reason",
        upcoming: "Upcoming", open: "Registration open", full: "Full", closed: "Registration closed",
        inProgress: "In progress", completed: "Completed", cancelled: "Cancelled", published: "Published",
        captain: "Captain", member: "Member", noRules: "Rules have not been added yet.", noPrizes: "No prizes have been announced yet.",
        noParticipants: "No registered participants yet.", solo: "Solo", team: "Team",
        bracket: "Tournament bracket",
        bracketUnavailable: "The bracket is temporarily unavailable. Please try again later.",
      };

  const tournament = await prisma.tournament.findFirst({
    where: {
      id: params.id,
      publishedAt: { not: null },
      status: { not: "DRAFT" },
      community: { isEnabled: true, game: { isEnabled: true } },
    },
    include: {
      community: { select: { name: true, slug: true, game: { select: { name: true } } } },
      rewardSnapshot: { select: { announcedRewards: true } },
      entries: {
        where: { status: "REGISTERED" },
        orderBy: { createdAt: "asc" },
        include: {
          members: {
            where: { status: "ACCEPTED" },
            orderBy: { createdAt: "asc" },
            select: { role: true, user: { select: { displayName: true } } },
          },
        },
      },
      _count: { select: { entries: { where: { status: { in: ["PENDING_ROSTER", "REGISTERED"] } } } } },
    },
  });
  if (!tournament) notFound();

  // The tournament visibility gate above must succeed first.
  // Only then may the bracket service receive the verified tournament ID.
  const [ownMember, bracketResult] = await Promise.all([
    user
      ? prisma.tournamentEntryMember.findFirst({
          where: { tournamentId: tournament.id, userId: user.id },
          include: {
            entry: {
              select: {
                status: true,
                teamName: true,
                members: {
                  where: { status: "ACCEPTED" },
                  select: { role: true, user: { select: { displayName: true } } },
                },
              },
            },
          },
        })
      : Promise.resolve(null),
    (async () => {
      try {
        return {
          ok: true as const,
          data: await readTournamentBracket({
            tournamentId: tournament.id,
            language: locale,
          }),
        };
      } catch {
        return { ok: false as const };
      }
    })(),
  ]);

  const ownDisqualificationLog = ownMember?.status === "ACCEPTED" && ownMember.entry.status === "DISQUALIFIED"
    ? await prisma.auditLog.findFirst({
        where: {
          targetType: "TOURNAMENT_ENTRY",
          targetId: ownMember.entryId,
          action: "TOURNAMENT_ENTRY_DISQUALIFIED",
          outcome: "SUCCESS",
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { metadata: true },
      })
    : null;
  const ownDisqualificationMetadata = ownDisqualificationLog?.metadata;
  const ownDisqualificationReason =
    ownDisqualificationMetadata && typeof ownDisqualificationMetadata === "object" && !Array.isArray(ownDisqualificationMetadata)
      ? (ownDisqualificationMetadata as Record<string, unknown>).reason
      : null;
  const safeOwnDisqualificationReason =
    typeof ownDisqualificationReason === "string" && ownDisqualificationReason.trim()
      ? ownDisqualificationReason.trim()
      : null;

  const registrationState = getTournamentRegistrationState({
    status: tournament.status,
    publishedAt: tournament.publishedAt,
    registrationOpensAt: tournament.registrationOpensAt,
    registrationClosesAt: tournament.registrationClosesAt,
    startsAt: tournament.startsAt,
    capacity: tournament.capacity,
    registeredEntries: tournament._count.entries,
  });
  const stateLabel = registrationState === "OPEN" ? copy.open
    : registrationState === "FULL" ? copy.full
    : registrationState === "UPCOMING" ? copy.upcoming : copy.closed;
  const statusLabel = tournament.status === "IN_PROGRESS" ? copy.inProgress
    : tournament.status === "COMPLETED" ? copy.completed
    : tournament.status === "CANCELLED" ? copy.cancelled
    : tournament.status === "REGISTRATION_OPEN" ? copy.open
    : tournament.status === "REGISTRATION_CLOSED" ? copy.closed : copy.published;
  const date = (value: Date | null) => value
    ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(value)
    : "—";
  const title = isArabic ? (tournament.titleAr || tournament.titleEn) : tournament.titleEn;
  const description = isArabic ? (tournament.descriptionAr || tournament.descriptionEn) : tournament.descriptionEn;
  const rules = isArabic ? (tournament.rulesAr || tournament.rulesEn) : tournament.rulesEn;
  const prizes = rewardLines(tournament.rewardSnapshot?.announcedRewards as RewardValue ?? null, locale);
  const ownState = ownMember?.status === "ACCEPTED" && ownMember.entry.status === "DISQUALIFIED" ? copy.disqualified
    : ownMember?.status === "INVITED" ? copy.invited
    : ownMember?.status === "ACCEPTED" && ownMember.entry.status === "REGISTERED" ? copy.registered
    : ownMember?.status === "ACCEPTED" ? copy.pending : copy.notJoined;
  const destination = `/tournaments/${encodeURIComponent(tournament.id)}`;
  const participationHref = user ? "/tournaments" : `/login?next=${encodeURIComponent(destination)}`;

  const remainingSlots = Math.max(0, tournament.capacity - tournament._count.entries);

  return (
    <main className="tournament-shell" dir={isArabic ? "rtl" : "ltr"} lang={locale}>
      <style>{`
        .tournament-details-layout {
          width: min(100%, 1040px);
          margin-inline: auto;
          padding: 28px 18px 64px;
        }
        .tournament-details-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.65fr) minmax(280px, .85fr);
          align-items: start;
          gap: 16px;
          margin-top: 20px;
        }
        .tournament-details-main,
        .tournament-details-sidebar {
          display: grid;
          min-width: 0;
          gap: 14px;
        }
        .tournament-details-hero { margin-top: 20px; }
        .tournament-details-hero .tournament-panel-header {
          align-items: flex-start;
          padding: 24px;
        }
        .tournament-details-hero h1 { margin: 8px 0; }
        .tournament-details-hero .tournament-description {
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }
        .tournament-direction-row {
          display: flex;
          min-width: 0;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
        }
        .tournament-participant-list { display: grid; gap: 12px; }
        .tournament-details-schedule {
          display: grid;
          gap: 8px;
          margin-top: 16px;
        }
        .tournament-details-schedule p {
          margin: 0;
          overflow-wrap: anywhere;
        }
        .tournament-details-action {
          display: flex;
          width: 100%;
          justify-content: center;
          margin-top: 18px;
          text-align: center;
        }
        .tournament-registration-panel .tournament-admin-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .tournament-prize-list {
          margin: 0;
          padding-inline-start: 20px;
          line-height: 1.9;
          overflow-wrap: anywhere;
        }
        .tournament-disqualification-panel {
          border-color: var(--tournament-danger);
        }
        .tournament-details-layout a:focus-visible {
          outline: 2px solid var(--tournament-gold-light);
          outline-offset: 3px;
        }
        @media (max-width: 760px) {
          .tournament-details-grid {
            grid-template-columns: minmax(0, 1fr);
          }
          .tournament-details-layout {
            padding-inline: 12px;
          }
        }
        @media (max-width: 420px) {
          .tournament-registration-panel .tournament-admin-grid {
            grid-template-columns: minmax(0, 1fr);
          }
        }
      `}</style>
      <div className="tournament-details-layout">
        <Link className="tournament-button tournament-button-ghost" href="/tournaments">
          ← {copy.back}
        </Link>

        <header className="tournament-panel tournament-details-hero">
          <div className="tournament-panel-header">
            <div>
              <p className="tournament-eyebrow">
                {tournament.community.name} · {tournament.community.game.name} ·
                {" "}{tournament.format === "SOLO" ? copy.solo : copy.team}
              </p>
              <h1 className="tournament-section-title">{title}</h1>
              {description && <p className="tournament-description">{description}</p>}
            </div>
            <div className="tournament-direction-row">
              <span className="tournament-badge">
                {copy.status}: {statusLabel}
              </span>
              <span className={`tournament-badge ${
                registrationState === "OPEN" ? "tournament-badge-open"
                  : registrationState === "FULL" ? "tournament-badge-full"
                    : registrationState === "UPCOMING" ? "tournament-badge-upcoming"
                      : "tournament-badge-closed"
              }`}>
                {stateLabel}
              </span>
            </div>
          </div>
        </header>

        <div className="tournament-details-grid">
          <div className="tournament-details-main">
            <section className="tournament-panel">
              <div className="tournament-panel-header">
                <h2 className="tournament-section-title">{copy.rules}</h2>
              </div>
              <div className="tournament-panel-body">
                <p className="tournament-description" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                  {rules || copy.noRules}
                </p>
              </div>
            </section>

            <section className="tournament-panel">
              <div className="tournament-panel-header">
                <h2 className="tournament-section-title">
                  {tournament.format === "TEAM" ? copy.teams : copy.participants}
                </h2>
                <span className="tournament-badge">
                  {tournament._count.entries} / {tournament.capacity}
                </span>
              </div>
              <div className="tournament-panel-body">
                {tournament.entries.length === 0 ? (
                  <p className="tournament-muted">{copy.noParticipants}</p>
                ) : (
                  <div className="tournament-participant-list">
                    {tournament.entries.map((entry) => (
                      <article className="tournament-card" key={entry.id}>
                        <div className="tournament-card-body">
                          {tournament.format === "TEAM" && (
                            <h3 className="tournament-section-title">
                              {entry.teamName || copy.team}
                            </h3>
                          )}
                          <div className="tournament-direction-row">
                            {entry.members.map((member, index) => (
                              <span className="tournament-badge" key={index}>
                                {member.user.displayName} · {member.role === "CAPTAIN" ? copy.captain : copy.member}
                              </span>
                            ))}
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>

          <aside className="tournament-details-sidebar">
            <section className="tournament-panel tournament-registration-panel">
              <div className="tournament-panel-header">
                <h2 className="tournament-section-title">{copy.manage}</h2>
                <span className="tournament-badge">{stateLabel}</span>
              </div>
              <div className="tournament-panel-body">
                <p className="tournament-description">{ownState}</p>
                <div className="tournament-admin-grid">
                  <div className="tournament-stat-card">
                    <strong className="tournament-stat-value">{tournament._count.entries}</strong>
                    <span className="tournament-stat-label">{copy.entries}</span>
                  </div>
                  <div className="tournament-stat-card">
                    <strong className="tournament-stat-value">{remainingSlots}</strong>
                    <span className="tournament-stat-label">{copy.remaining}</span>
                  </div>
                </div>
                <div className="tournament-details-schedule">
                  {tournament.registrationOpensAt && (
                    <p>{copy.opens}: {date(tournament.registrationOpensAt)}</p>
                  )}
                  <p>{copy.closes}: {date(tournament.registrationClosesAt)}</p>
                  <p>{copy.starts}: {date(tournament.startsAt)}</p>
                  {tournament.endsAt && <p>{copy.ends}: {date(tournament.endsAt)}</p>}
                </div>
                {ownMember?.status !== "INVITED" && (
                  <Link
                    className="tournament-button tournament-button-primary tournament-details-action"
                    href={participationHref}
                  >
                    {user ? copy.manage : copy.signIn}
                  </Link>
                )}
              </div>
            </section>

            <section className="tournament-panel">
              <div className="tournament-panel-header">
                <h2 className="tournament-section-title">{copy.capacity}</h2>
              </div>
              <div className="tournament-panel-body">
                <div className="tournament-admin-grid">
                  <div className="tournament-stat-card">
                    <strong className="tournament-stat-value">
                      {tournament.format === "TEAM" ? copy.team : copy.solo}
                    </strong>
                    <span className="tournament-stat-label">{copy.format}</span>
                  </div>
                  {tournament.teamSize && (
                    <div className="tournament-stat-card">
                      <strong className="tournament-stat-value">{tournament.teamSize}</strong>
                      <span className="tournament-stat-label">{copy.teamSize}</span>
                    </div>
                  )}
                  <div className="tournament-stat-card">
                    <strong className="tournament-stat-value">{tournament.capacity}</strong>
                    <span className="tournament-stat-label">{copy.capacity}</span>
                  </div>
                </div>
              </div>
            </section>

            {prizes.length > 0 && (
              <section className="tournament-panel">
                <div className="tournament-panel-header">
                  <h2 className="tournament-section-title">{copy.prizes}</h2>
                </div>
                <div className="tournament-panel-body">
                  <ul className="tournament-prize-list">
                    {prizes.map((line, index) => <li key={index}>{line}</li>)}
                  </ul>
                </div>
              </section>
            )}

            {ownMember?.status === "ACCEPTED" &&
              ownMember.entry.status === "DISQUALIFIED" &&
              safeOwnDisqualificationReason && (
                <section className="tournament-panel tournament-disqualification-panel" role="status">
                  <div className="tournament-panel-header">
                    <h2 className="tournament-section-title">{copy.disqualified}</h2>
                  </div>
                  <div className="tournament-panel-body">
                    <strong>{copy.disqualificationReason}</strong>
                    <p className="tournament-description">
                      {safeOwnDisqualificationReason}
                    </p>
                  </div>
                </section>
              )}
          </aside>
        </div>

        <section className="tournament-panel">
          <div className="tournament-panel-header">
            <h2 className="tournament-section-title">
              {copy.bracket}
            </h2>
          </div>
          <div className="tournament-panel-body">
            {bracketResult.ok ? (
              <TournamentBracketView
                language={locale}
                rounds={bracketResult.data?.rounds ?? []}
              />
            ) : (
              <p className="tournament-muted" role="status">
                {copy.bracketUnavailable}
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
