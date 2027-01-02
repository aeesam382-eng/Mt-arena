import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin-shell";
import { getRequestLanguage } from "@/lib/request-language";
import { getCurrentUser } from "@/lib/auth-session";
import { hasAdminPermission } from "@/lib/admin-authorization";
import { TournamentEntryAction } from "@/components/tournaments/tournament-entry-action";
import { TournamentBracketAdminActions } from "@/components/tournaments/tournament-bracket-admin-actions";
import TournamentBracketView from "@/components/tournaments/tournament-bracket-view";
import AdminMatchResults, {
  type AdminTournamentBracketData,
} from "@/components/tournaments/admin-match-results";
import AdminTournamentEditForm from "@/components/tournaments/admin-tournament-edit-form";
import AdminTournamentLifecycleActions from "@/components/tournaments/admin-tournament-lifecycle-actions";
import AdminChampionPayoutAction from "@/components/tournaments/admin-champion-payout-action";
import { prisma } from "@/lib/prisma";
import { getTournamentRegistrationState } from "@/lib/tournaments/registration-service";
import {
  readTournamentBracket,
  readTournamentBracketForAdmin,
} from "@/lib/tournaments/bracket-read-service";

export const dynamic = "force-dynamic";

const copy = {
  en: {
    back: "Back to tournaments",
    overview: "Tournament overview",
    community: "Community",
    format: "Format",
    solo: "Solo",
    team: "Team",
    status: "Tournament status",
    registration: "Registration state",
    capacity: "Capacity",
    entries: "Registered entries",
    participants: "Accepted participants",
    teamSize: "Team size",
    schedule: "Schedule",
    opens: "Registration opens",
    closes: "Registration closes",
    starts: "Tournament starts",
    ends: "Tournament ends",
    description: "Description",
    rules: "Rules",
    noDescription: "No description provided.",
    noRules: "No rules provided.",
    draft: "Draft",
    published: "Published",
    registrationOpen: "Registration open",
    registrationClosed: "Registration closed",
    running: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
    upcoming: "Upcoming",
    full: "Full",
    closed: "Closed",
    notPublished: "Not published",
    entriesSection: "Entries",
    registered: "Registered",
    pendingRoster: "Completing roster",
    withdrawn: "Withdrawn",
    disqualified: "Disqualified",
    teamName: "Team",
    noTeamName: "No team name",
    registeredAt: "Registration date",
    members: "Team members",
    captain: "Captain",
    member: "Member",
    accepted: "Accepted",
    invited: "Invited",
    declined: "Invitation declined",
    registeredCount: "Registered entries",
    pendingRosterCount: "Entries completing roster",
    withdrawnCount: "Withdrawn entries",
    disqualifiedCount: "Disqualified entries",
    acceptedMembers: "Accepted members",
    invitedMembers: "Invited members",
    noEntries: "No entries have been submitted for this tournament yet.",
    bracket: "Tournament bracket",
    bracketReadError: "The tournament bracket could not be loaded. Please refresh the page.",
    bracketRegistrationNotClosed: "Registration must close before bracket generation.",
    bracketTournamentStarted: "Bracket generation is unavailable after the tournament starts.",
    bracketMatchStarted: "Regeneration is locked after a match has started.",
    bracketInsufficientEntries: "There are not enough eligible entries to generate the bracket.",
  },
  ar: {
    back: "العودة إلى البطولات",
    overview: "نظرة عامة على البطولة",
    community: "المجتمع",
    format: "النمط",
    solo: "فردي",
    team: "فرق",
    status: "حالة البطولة",
    registration: "حالة التسجيل",
    capacity: "السعة",
    entries: "التسجيلات المعتمدة",
    participants: "المشاركون المقبولون",
    teamSize: "حجم الفريق",
    schedule: "المواعيد",
    opens: "فتح التسجيل",
    closes: "إغلاق التسجيل",
    starts: "بداية البطولة",
    ends: "نهاية البطولة",
    description: "الوصف",
    rules: "القواعد",
    noDescription: "لم تتم إضافة وصف.",
    noRules: "لم تتم إضافة قواعد.",
    draft: "مسودة",
    published: "منشورة",
    registrationOpen: "التسجيل مفتوح",
    registrationClosed: "التسجيل مغلق",
    running: "جارية",
    completed: "مكتملة",
    cancelled: "ملغاة",
    upcoming: "قادمة",
    full: "مكتملة العدد",
    closed: "مغلق",
    notPublished: "غير منشورة",
    entriesSection: "المشاركات",
    registered: "مسجل",
    pendingRoster: "قيد اكتمال الفريق",
    withdrawn: "منسحب",
    disqualified: "مستبعد",
    teamName: "الفريق",
    noTeamName: "لم يُحدد اسم للفريق",
    registeredAt: "تاريخ التسجيل",
    members: "أعضاء الفريق",
    captain: "قائد",
    member: "عضو",
    accepted: "مقبول",
    invited: "مدعو",
    declined: "مرفوض الدعوة",
    registeredCount: "التسجيلات المسجلة",
    pendingRosterCount: "التسجيلات قيد الاكتمال",
    withdrawnCount: "التسجيلات المنسحبة",
    disqualifiedCount: "المشاركات المستبعدة",
    acceptedMembers: "الأعضاء المقبولون",
    invitedMembers: "الأعضاء المدعوون",
    noEntries: "لا توجد مشاركات في هذه البطولة حتى الآن.",
    bracket: "براكت البطولة",
    bracketReadError: "تعذرت قراءة براكت البطولة. يرجى تحديث الصفحة.",
    bracketRegistrationNotClosed: "يجب إغلاق التسجيل قبل توليد البراكت.",
    bracketTournamentStarted: "لا يمكن توليد البراكت بعد بدء البطولة.",
    bracketMatchStarted: "إعادة التوليد مقفلة بعد بدء إحدى المباريات.",
    bracketInsufficientEntries: "عدد المشاركات المؤهلة غير كافٍ لتوليد البراكت.",
  },
} as const;

export default async function TournamentAdminDetailsPage({
  params,
}: {
  params: { id: string };
}) {
  const requestedLanguage = await getRequestLanguage();
  const language = requestedLanguage === "ar" ? "ar" : "en";
  const labels = copy[language];
  const currentUser = await getCurrentUser();
  const canManageEntries = currentUser
    ? await hasAdminPermission(currentUser.id, "tournaments.entries.manage")
    : false;
  const canStartTournament = currentUser
    ? await hasAdminPermission(currentUser.id, "tournaments.rewards.manage")
    : false;
  const platformOwner = currentUser
    ? await prisma.platformOwner.findUnique({
        where: { singleton: true },
        select: { userId: true },
      })
    : null;
  const canManageBracket = currentUser
    ? platformOwner?.userId === currentUser.id ||
      await hasAdminPermission(currentUser.id, "tournaments.bracket.manage")
    : false;
  const now = new Date();

  const tournament = await prisma.tournament.findUnique({
    where: { id: params.id },
    include: {
      community: {
        select: { name: true },
      },
      entries: {
        select: {
          id: true,
          teamName: true,
          status: true,
          createdAt: true,
          members: {
            select: {
              id: true,
              role: true,
              status: true,
              user: {
                select: {
                  displayName: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      },
      champion: {
        select: { id: true },
      },
    },
  });

  if (!tournament) {
    notFound();
  }

  const [communities, participantCount, canEditTournament] = await Promise.all([
    prisma.community.findMany({
      where: {
        OR: [
          { isEnabled: true },
          { id: tournament.communityId },
        ],
      },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.tournamentEntry.count({
      where: {
        tournamentId: tournament.id,
        status: { in: ["PENDING_ROSTER", "REGISTERED"] },
      },
    }),
    currentUser
      ? hasAdminPermission(currentUser.id, "admin.access")
      : Promise.resolve(false),
  ]);

  const registeredEntriesCount = tournament.entries.filter(
    (entry) => entry.status === "REGISTERED",
  ).length;
  const pendingRosterCount = tournament.entries.filter(
    (entry) => entry.status === "PENDING_ROSTER",
  ).length;
  const withdrawnCount = tournament.entries.filter(
    (entry) => entry.status === "WITHDRAWN",
  ).length;
  const disqualifiedCount = tournament.entries.filter(
    (entry) => entry.status === "DISQUALIFIED",
  ).length;
  const acceptedMembersCount = tournament.entries.reduce(
    (total, entry) =>
      total + entry.members.filter((member) => member.status === "ACCEPTED").length,
    0,
  );
  const invitedMembersCount = tournament.entries.reduce(
    (total, entry) =>
      total + entry.members.filter((member) => member.status === "INVITED").length,
    0,
  );

  let bracketReadFailed = false;
  let bracketView: Awaited<ReturnType<typeof readTournamentBracket>> = null;
  let startedMatchCount = 0;

  try {
    const [readResult, startedCount] = await Promise.all([
      readTournamentBracket({ tournamentId: params.id, language }),
      prisma.tournamentMatch.count({
        where: {
          tournamentId: params.id,
          bracket: { is: { status: "ACTIVE" } },
          OR: [
            { startedAt: { not: null } },
            { completedAt: { not: null } },
            { status: "IN_PROGRESS" },
            { status: "COMPLETED" },
          ],
        },
      }),
    ]);
    bracketView = readResult;
    startedMatchCount = startedCount;
  } catch {
    bracketReadFailed = true;
  }

  let adminBracketView: AdminTournamentBracketData | null = null;
  if (currentUser) {
    try {
      adminBracketView = (await readTournamentBracketForAdmin(
        params.id,
        currentUser.id,
      )) as AdminTournamentBracketData | null;
    } catch {
      adminBracketView = null;
    }
  }

  const hasActiveBracket = !bracketReadFailed && bracketView !== null;
  let bracketDisabledReason: { ar: string; en: string } | null = null;

  if (tournament.status !== "REGISTRATION_CLOSED") {
    bracketDisabledReason = {
      ar: copy.ar.bracketRegistrationNotClosed,
      en: copy.en.bracketRegistrationNotClosed,
    };
  } else if (tournament.startsAt <= now) {
    bracketDisabledReason = {
      ar: copy.ar.bracketTournamentStarted,
      en: copy.en.bracketTournamentStarted,
    };
  } else if (hasActiveBracket && startedMatchCount > 0) {
    bracketDisabledReason = {
      ar: copy.ar.bracketMatchStarted,
      en: copy.en.bracketMatchStarted,
    };
  } else if (registeredEntriesCount < 2) {
    bracketDisabledReason = {
      ar: copy.ar.bracketInsufficientEntries,
      en: copy.en.bracketInsufficientEntries,
    };
  }

  const canGenerate =
    canManageBracket &&
    !bracketReadFailed &&
    !hasActiveBracket &&
    bracketDisabledReason === null;
  const canRegenerate =
    canManageBracket &&
    !bracketReadFailed &&
    hasActiveBracket &&
    bracketDisabledReason === null;

  const registrationState = getTournamentRegistrationState({
    status: tournament.status,
    publishedAt: tournament.publishedAt,
    registrationOpensAt: tournament.registrationOpensAt,
    registrationClosesAt: tournament.registrationClosesAt,
    startsAt: tournament.startsAt,
    capacity: tournament.capacity,
    registeredEntries: registeredEntriesCount,
  }, now);

  const statusLabels: Record<string, string> = {
    DRAFT: labels.draft,
    PUBLISHED: labels.published,
    REGISTRATION_OPEN: labels.registrationOpen,
    REGISTRATION_CLOSED: labels.registrationClosed,
    IN_PROGRESS: labels.running,
    COMPLETED: labels.completed,
    CANCELLED: labels.cancelled,
  };

  const registrationLabels: Record<string, string> = {
    NOT_PUBLISHED: labels.notPublished,
    UPCOMING: labels.upcoming,
    OPEN: labels.registrationOpen,
    FULL: labels.full,
    CLOSED: labels.closed,
  };

  const entryStatusLabels: Record<string, string> = {
    REGISTERED: labels.registered,
    PENDING_ROSTER: labels.pendingRoster,
    WITHDRAWN: labels.withdrawn,
    DISQUALIFIED: labels.disqualified,
  };

  const memberRoleLabels: Record<string, string> = {
    CAPTAIN: labels.captain,
    MEMBER: labels.member,
  };

  const memberStatusLabels: Record<string, string> = {
    ACCEPTED: labels.accepted,
    INVITED: labels.invited,
    DECLINED: labels.declined,
  };

  const date = (value: Date | null) =>
    value
      ? new Intl.DateTimeFormat(language, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(value)
      : "—";

  const title =
    language === "ar"
      ? tournament.titleAr || tournament.titleEn
      : tournament.titleEn;

  const description =
    language === "ar"
      ? tournament.descriptionAr || tournament.descriptionEn
      : tournament.descriptionEn;

  const rules =
    language === "ar"
      ? tournament.rulesAr || tournament.rulesEn
      : tournament.rulesEn;

  const statusBadgeClass =
    tournament.status === "DRAFT"
      ? "tournament-badge-pending"
      : tournament.status === "PUBLISHED"
        ? "tournament-badge-upcoming"
        : tournament.status === "REGISTRATION_OPEN" ||
            tournament.status === "IN_PROGRESS"
          ? "tournament-badge-open"
          : "tournament-badge-closed";

  const registrationBadgeClass =
    registrationState === "OPEN"
      ? "tournament-badge-open"
      : registrationState === "UPCOMING"
        ? "tournament-badge-upcoming"
        : registrationState === "FULL"
          ? "tournament-badge-full"
          : "tournament-badge-closed";

  const entryBadgeClasses: Record<string, string> = {
    REGISTERED: "tournament-badge-open",
    PENDING_ROSTER: "tournament-badge-pending",
    WITHDRAWN: "tournament-badge-closed",
    DISQUALIFIED: "tournament-badge-rejected",
  };

  return (
    <AdminShell
      active="tournaments"
      eyebrow={labels.overview}
      title={title}
      description={labels.overview}
    >
      <div
        className="tournament-shell"
        dir={language === "ar" ? "rtl" : "ltr"}
        lang={language}
      >
        <header className="tournament-panel">
          <div className="tournament-panel-header">
            <div>
              <p className="tournament-eyebrow">{tournament.community.name}</p>
              <h1 className="tournament-section-title">{title}</h1>
              <div className="tournament-direction-row">
                <span className={`tournament-badge ${statusBadgeClass}`}>
                  {statusLabels[tournament.status]}
                </span>
                <span className={`tournament-badge ${registrationBadgeClass}`}>
                  {registrationLabels[registrationState]}
                </span>
              </div>
            </div>
            <Link
              href="/admin/tournaments"
              className="tournament-button tournament-button-secondary"
            >
              {labels.back}
            </Link>
          </div>
        </header>

        <section className="tournament-panel">
          <div className="tournament-panel-header">
            <h2 className="tournament-section-title">{labels.overview}</h2>
          </div>
          <div className="tournament-panel-body">
            <div className="tournament-admin-grid">
              <article className="tournament-stat-card">
                <span className="tournament-stat-label">{labels.community}</span>
                <strong className="tournament-stat-value">
                  {tournament.community.name}
                </strong>
              </article>
              <article className="tournament-stat-card">
                <span className="tournament-stat-label">{labels.format}</span>
                <strong className="tournament-stat-value">
                  {tournament.format === "SOLO" ? labels.solo : labels.team}
                </strong>
              </article>
              <article className="tournament-stat-card">
                <span className="tournament-stat-label">{labels.capacity}</span>
                <strong className="tournament-stat-value">
                  {registeredEntriesCount} / {tournament.capacity}
                </strong>
              </article>
              {tournament.format === "TEAM" && (
                <article className="tournament-stat-card">
                  <span className="tournament-stat-label">{labels.teamSize}</span>
                  <strong className="tournament-stat-value">
                    {tournament.teamSize ?? "—"}
                  </strong>
                </article>
              )}
            </div>
          </div>
        </section>

        {canEditTournament && (
          <AdminTournamentLifecycleActions
            language={language}
            tournamentId={tournament.id}
            status={tournament.status}
            registrationOpensAt={tournament.registrationOpensAt}
            registrationClosesAt={tournament.registrationClosesAt}
            startsAt={tournament.startsAt}
            capacity={tournament.capacity}
            registeredEntries={registeredEntriesCount}
            hasChampion={Boolean(tournament.champion)}
            canStartTournament={canStartTournament}
          />
        )}

        <section className="tournament-panel">
          <div className="tournament-panel-header">
            <h2 className="tournament-section-title">{labels.schedule}</h2>
          </div>
          <div className="tournament-panel-body">
            <div className="tournament-admin-grid">
              {tournament.registrationOpensAt && (
                <article className="tournament-stat-card">
                  <span className="tournament-stat-label">{labels.opens}</span>
                  <strong className="tournament-stat-value">
                    {date(tournament.registrationOpensAt)}
                  </strong>
                </article>
              )}
              <article className="tournament-stat-card">
                <span className="tournament-stat-label">{labels.closes}</span>
                <strong className="tournament-stat-value">
                  {date(tournament.registrationClosesAt)}
                </strong>
              </article>
              <article className="tournament-stat-card">
                <span className="tournament-stat-label">{labels.starts}</span>
                <strong className="tournament-stat-value">
                  {date(tournament.startsAt)}
                </strong>
              </article>
              <article className="tournament-stat-card">
                <span className="tournament-stat-label">{labels.ends}</span>
                <strong className="tournament-stat-value">
                  {date(tournament.endsAt)}
                </strong>
              </article>
            </div>
          </div>
        </section>

        {bracketReadFailed ? (
          <section className="tournament-panel">
            <div className="tournament-panel-header">
              <h2 className="tournament-section-title">{labels.bracket}</h2>
            </div>
            <div className="tournament-panel-body">
              <p className="tournament-review-state is-pending" role="status">
                {labels.bracketReadError}
              </p>
            </div>
          </section>
        ) : (
          <>
            <section className="tournament-panel">
              <div className="tournament-panel-header">
                <h2 className="tournament-section-title">{labels.bracket}</h2>
              </div>
              <div className="tournament-panel-body">
                {bracketView ? (
                  <TournamentBracketView {...bracketView} />
                ) : (
                  <TournamentBracketView language={language} rounds={[]} />
                )}
              </div>
            </section>
            {canManageBracket && (
              <TournamentBracketAdminActions
                tournamentId={params.id}
                language={language}
                hasActiveBracket={hasActiveBracket}
                canGenerate={canGenerate}
                canRegenerate={canRegenerate}
                disabledReason={bracketDisabledReason}
              />
            )}
          </>
        )}

        {canEditTournament && (
          <AdminTournamentEditForm
            language={language}
            tournamentId={tournament.id}
            values={{
              communityId: tournament.communityId,
              titleEn: tournament.titleEn,
              titleAr: tournament.titleAr ?? "",
              descriptionEn: tournament.descriptionEn,
              descriptionAr: tournament.descriptionAr ?? "",
              rulesEn: tournament.rulesEn,
              rulesAr: tournament.rulesAr,
              format: tournament.format,
              teamSize: tournament.teamSize,
              capacity: tournament.capacity,
              registrationOpensAt: tournament.registrationOpensAt,
              registrationClosesAt: tournament.registrationClosesAt,
              startsAt: tournament.startsAt,
              endsAt: tournament.endsAt,
            }}
            status={tournament.status}
            communities={communities}
            participantCount={participantCount}
          />
        )}

        {adminBracketView && (
          <AdminMatchResults language={language} data={adminBracketView} />
        )}

        <AdminChampionPayoutAction
          language={language}
          tournamentId={tournament.id}
          hasChampion={Boolean(tournament.champion)}
          canManageRewards={canStartTournament}
        />

        <section className="tournament-admin-grid">
          <article className="tournament-panel">
            <div className="tournament-panel-header">
              <h2 className="tournament-section-title">{labels.description}</h2>
            </div>
            <div className="tournament-panel-body">
              <p className="tournament-description" style={{ whiteSpace: "pre-wrap" }}>
                {description || labels.noDescription}
              </p>
            </div>
          </article>

          <article className="tournament-panel">
            <div className="tournament-panel-header">
              <h2 className="tournament-section-title">{labels.rules}</h2>
            </div>
            <div className="tournament-panel-body">
              <p className="tournament-description" style={{ whiteSpace: "pre-wrap" }}>
                {rules || labels.noRules}
              </p>
            </div>
          </article>
        </section>

        <section className="tournament-panel">
          <div className="tournament-panel-header">
            <h2 className="tournament-section-title">{labels.entriesSection}</h2>
          </div>
          <div className="tournament-panel-body">
            <div className="tournament-admin-grid">
              <article className="tournament-stat-card">
                <span className="tournament-stat-label">{labels.registeredCount}</span>
                <strong className="tournament-stat-value">{registeredEntriesCount}</strong>
              </article>
              <article className="tournament-stat-card">
                <span className="tournament-stat-label">{labels.pendingRosterCount}</span>
                <strong className="tournament-stat-value">{pendingRosterCount}</strong>
              </article>
              <article className="tournament-stat-card">
                <span className="tournament-stat-label">{labels.withdrawnCount}</span>
                <strong className="tournament-stat-value">{withdrawnCount}</strong>
              </article>
              <article className="tournament-stat-card">
                <span className="tournament-stat-label">{labels.disqualifiedCount}</span>
                <strong className="tournament-stat-value">{disqualifiedCount}</strong>
              </article>
              <article className="tournament-stat-card">
                <span className="tournament-stat-label">{labels.acceptedMembers}</span>
                <strong className="tournament-stat-value">{acceptedMembersCount}</strong>
              </article>
              <article className="tournament-stat-card">
                <span className="tournament-stat-label">{labels.invitedMembers}</span>
                <strong className="tournament-stat-value">{invitedMembersCount}</strong>
              </article>
            </div>

            {tournament.entries.length === 0 ? (
              <p className="tournament-table-empty">{labels.noEntries}</p>
            ) : (
              <div className="tournament-table-wrap">
                <table className="tournament-table">
                  <thead>
                    <tr>
                      <th>{labels.teamName}</th>
                      <th>{labels.members}</th>
                      <th>{labels.status}</th>
                      <th>{labels.registeredAt}</th>
                      {canManageEntries && <th />}
                    </tr>
                  </thead>
                  <tbody>
                    {tournament.entries.map((entry) => (
                      <tr key={entry.id}>
                        <td>
                          <strong>{entry.teamName || labels.noTeamName}</strong>
                        </td>
                        <td>
                          {entry.members.length === 0 ? (
                            "—"
                          ) : (
                            <div>
                              {entry.members.map((member) => (
                                <div key={member.id}>
                                  <strong>{member.user.displayName}</strong>
                                  {" — "}
                                  {memberRoleLabels[member.role]}
                                  {" — "}
                                  {memberStatusLabels[member.status]}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                        <td>
                          <span
                            className={`tournament-badge ${entryBadgeClasses[entry.status]}`}
                          >
                            {entryStatusLabels[entry.status]}
                          </span>
                        </td>
                        <td>{date(entry.createdAt)}</td>
                        {canManageEntries && (
                          <td>
                            {(entry.status === "REGISTERED" ||
                              entry.status === "PENDING_ROSTER" ||
                              entry.status === "DISQUALIFIED") && (
                              <TournamentEntryAction
                                entryId={entry.id}
                                status={entry.status}
                                language={language}
                              />
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </AdminShell>
  );
}
