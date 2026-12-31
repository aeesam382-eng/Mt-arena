import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin-shell";
import styles from "../../admin.module.css";
import { getRequestLanguage } from "@/lib/request-language";
import { getCurrentUser } from "@/lib/auth-session";
import { hasAdminPermission } from "@/lib/admin-authorization";
import { TournamentEntryAction } from "@/components/tournaments/tournament-entry-action";
import { prisma } from "@/lib/prisma";
import { getTournamentRegistrationState } from "@/lib/tournaments/registration-service";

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
    sections: "Management sections",
    building: "Under construction",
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
    matches: "Matches",
    bracket: "Bracket",
    winners: "Winners",
    publishing: "Publishing & content",
    noActions: "These sections will be activated in their dedicated implementation steps.",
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
    sections: "أقسام الإدارة",
    building: "قيد البناء",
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
    matches: "المباريات",
    bracket: "البراكت",
    winners: "الفائزون",
    publishing: "النشر والمحتوى",
    noActions: "سيتم تفعيل هذه الأقسام في خطوات تنفيذها المستقلة.",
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
    },
  });

  if (!tournament) {
    notFound();
  }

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

  const sections = [
    { title: labels.matches },
    { title: labels.bracket },
    { title: labels.winners },
    { title: labels.publishing },
  ];

  return (
    <AdminShell
      active="tournaments"
      eyebrow={labels.overview}
      title={title}
      description={labels.overview}
    >
      <div className={styles.adminPage}>
        <Link
          href="/admin/tournaments"
          className={styles.note}
        >
          ← {labels.back}
        </Link>

        <section className={styles.metrics}>
          <article className={styles.metric}>
            <span>{labels.status}</span>
            <strong>{statusLabels[tournament.status]}</strong>
          </article>

          <article className={styles.metric}>
            <span>{labels.registration}</span>
            <strong>
              {registrationLabels[registrationState]}
            </strong>
          </article>

          <article className={styles.metric}>
            <span>{labels.entries}</span>
            <strong>{registeredEntriesCount}</strong>
          </article>

          <article className={styles.metric}>
            <span>{labels.participants}</span>
            <strong>{acceptedMembersCount}</strong>
          </article>
        </section>

        <section className={styles.section}>
          <div className={styles.panel}>
            <p className={styles.eyebrow}>
              {labels.overview}
            </p>

            <div className={styles.twoCols}>
              <div>
                <h3>{labels.community}</h3>
                <p>{tournament.community.name}</p>
              </div>

              <div>
                <h3>{labels.format}</h3>
                <p>
                  {tournament.format === "SOLO"
                    ? labels.solo
                    : labels.team}
                </p>
              </div>

              <div>
                <h3>{labels.capacity}</h3>
                <p>{registeredEntriesCount} / {tournament.capacity}</p>
              </div>

              {tournament.format === "TEAM" && (
                <div>
                  <h3>{labels.teamSize}</h3>
                  <p>{tournament.teamSize ?? "—"}</p>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.panel}>
            <p className={styles.eyebrow}>
              {labels.schedule}
            </p>

            <div className={styles.twoCols}>
              {tournament.registrationOpensAt && (
                <div>
                  <h3>{labels.opens}</h3>
                  <p>{date(tournament.registrationOpensAt)}</p>
                </div>
              )}

              <div>
                <h3>{labels.closes}</h3>
                <p>{date(tournament.registrationClosesAt)}</p>
              </div>

              <div>
                <h3>{labels.starts}</h3>
                <p>{date(tournament.startsAt)}</p>
              </div>

              <div>
                <h3>{labels.ends}</h3>
                <p>{date(tournament.endsAt)}</p>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.twoCols}>
            <article className={styles.panel}>
              <p className={styles.eyebrow}>
                {labels.description}
              </p>
              <p style={{ whiteSpace: "pre-wrap" }}>
                {description || labels.noDescription}
              </p>
            </article>

            <article className={styles.panel}>
              <p className={styles.eyebrow}>
                {labels.rules}
              </p>
              <p style={{ whiteSpace: "pre-wrap" }}>
                {rules || labels.noRules}
              </p>
            </article>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.panel}>
            <p className={styles.eyebrow}>
              {labels.entriesSection}
            </p>

            <div className={styles.metrics}>
              <article className={styles.metric}>
                <span>{labels.registeredCount}</span>
                <strong>{registeredEntriesCount}</strong>
              </article>
              <article className={styles.metric}>
                <span>{labels.pendingRosterCount}</span>
                <strong>{pendingRosterCount}</strong>
              </article>
              <article className={styles.metric}>
                <span>{labels.withdrawnCount}</span>
                <strong>{withdrawnCount}</strong>
              </article>
              <article className={styles.metric}>
                <span>{labels.disqualifiedCount}</span>
                <strong>{disqualifiedCount}</strong>
              </article>
              <article className={styles.metric}>
                <span>{labels.acceptedMembers}</span>
                <strong>{acceptedMembersCount}</strong>
              </article>
              <article className={styles.metric}>
                <span>{labels.invitedMembers}</span>
                <strong>{invitedMembersCount}</strong>
              </article>
            </div>

            {tournament.entries.length === 0 ? (
              <p className={styles.disclaimer}>
                {labels.noEntries}
              </p>
            ) : (
              <div className={styles.offerGrid}>
                {tournament.entries.map((entry) => (
                  <article className={styles.offer} key={entry.id}>
                    <h3>{entryStatusLabels[entry.status]}</h3>

                    {entry.teamName && (
                      <p>
                        <strong>{labels.teamName}: </strong>
                        {entry.teamName}
                      </p>
                    )}

                    <p>
                      <strong>{labels.registeredAt}: </strong>
                      {date(entry.createdAt)}
                    </p>

                    <h4>{labels.members}</h4>
                    {entry.members.length === 0 ? (
                      <p className={styles.disclaimer}>—</p>
                    ) : (
                      <ul>
                        {entry.members.map((member) => (
                          <li key={member.id}>
                            <strong>{member.user.displayName}</strong>
                            {" — "}
                            {memberRoleLabels[member.role]}
                            {" — "}
                            {memberStatusLabels[member.status]}
                          </li>
                        ))}
                      </ul>
                    )}
                    {canManageEntries && (entry.status === "REGISTERED" || entry.status === "PENDING_ROSTER" || entry.status === "DISQUALIFIED") && (
                      <TournamentEntryAction
                        entryId={entry.id}
                        status={entry.status}
                        language={language}
                      />
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.panel}>
            <p className={styles.eyebrow}>
              {labels.sections}
            </p>

            <div className={styles.offerGrid}>
              {sections.map((section) => (
                <article
                  className={styles.offer}
                  key={section.title}
                >
                  <h3>{section.title}</h3>
                  <span className={styles.disabledAction}>
                    {labels.building}
                  </span>
                </article>
              ))}
            </div>

            <p className={styles.disclaimer}>
              {labels.noActions}
            </p>
          </div>
        </section>
      </div>
    </AdminShell>
  );
}
