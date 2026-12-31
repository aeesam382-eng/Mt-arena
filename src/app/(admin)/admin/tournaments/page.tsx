import Link from "next/link";
import { AdminShell } from "@/components/admin-shell";
import styles from "../admin.module.css";
import { getRequestLanguage } from "@/lib/request-language";
import { uiCopy } from "@/lib/ui-copy";
import { prisma } from "@/lib/prisma";
import TournamentCreateForm from "@/components/tournaments/tournament-create-form";
import { getTournamentRegistrationState } from "@/lib/tournaments/registration-service";

export const dynamic = "force-dynamic";

const copy = {
  en: {
    overview: "Tournament overview",
    overviewDescription:
      "A clear view of tournament activity, registrations and the latest competitions.",
    tournaments: "Tournaments",
    running: "Running tournaments",
    upcoming: "Upcoming published tournaments",
    registration: "Registration open",
    participants: "Registered participants",
    latest: "Competition management",
    empty: "No tournaments yet.",
    open: "Open details",
    mode: "Format",
    capacity: "Capacity",
    date: "Start date",
    community: "Community",
    status: "Status",
    registrants: "Registered",
    solo: "Solo",
    team: "Team",
    draft: "Draft",
    published: "Published",
    registrationOpen: "Registration open",
    registrationClosed: "Registration closed",
    inProgress: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
    upcomingState: "Upcoming",
    full: "Full",
    closed: "Registration closed",
    createDescription:
      "Set the community, competition format and registration schedule.",
    checklistDescription:
      "Review the tournament setup before opening registration.",
    fairDescription:
      "Keep competition rules and participant decisions clear and consistent.",
  },
  ar: {
    overview: "نظرة عامة على البطولات",
    overviewDescription:
      "متابعة نشاط البطولات والتسجيلات وأحدث المنافسات من لوحة واحدة.",
    tournaments: "البطولات",
    running: "البطولات الجارية",
    upcoming: "البطولات القادمة المنشورة",
    registration: "التسجيل المفتوح",
    participants: "المشاركون المسجلون",
    latest: "إدارة المنافسات",
    empty: "لا توجد بطولات بعد.",
    open: "فتح التفاصيل",
    mode: "النمط",
    capacity: "السعة",
    date: "موعد البداية",
    community: "المجتمع",
    status: "الحالة",
    registrants: "المسجلون",
    solo: "فردي",
    team: "فرق",
    draft: "مسودة",
    published: "منشورة",
    registrationOpen: "التسجيل مفتوح",
    registrationClosed: "التسجيل مغلق",
    inProgress: "جارية",
    completed: "مكتملة",
    cancelled: "ملغاة",
    upcomingState: "قادمة",
    full: "مكتملة العدد",
    closed: "التسجيل مغلق",
    createDescription:
      "حدد المجتمع ونمط المنافسة والجدول الزمني للتسجيل.",
    checklistDescription:
      "راجع إعدادات البطولة قبل فتح التسجيل.",
    fairDescription:
      "حافظ على وضوح قواعد المنافسة وقرارات المشاركين واتساقها.",
  },
} as const;

export default async function TournamentAdminPage() {
  const requestedLanguage = await getRequestLanguage();
  const language = requestedLanguage === "ar" ? "ar" : "en";
  const locale = language;
  const t = (key: Parameters<typeof uiCopy>[1]) =>
    uiCopy(language, key);
  const labels = copy[language];
  const now = new Date();

  const [tournaments, communities] = await Promise.all([
    prisma.tournament.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        community: {
          select: { name: true },
        },
        _count: {
          select: {
            entries: {
              where: { status: "REGISTERED" },
            },
          },
        },
        entries: {
          where: { status: "REGISTERED" },
          select: {
            _count: {
              select: {
                members: {
                  where: { status: "ACCEPTED" },
                },
              },
            },
          },
        },
      },
    }),

    prisma.community.findMany({
      select: {
        id: true,
        slug: true,
        name: true,
        isEnabled: true,
        game: {
          select: {
            name: true,
            isEnabled: true,
          },
        },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const registrationState = (item: (typeof tournaments)[number]) =>
    getTournamentRegistrationState({
      status: item.status,
      publishedAt: item.publishedAt,
      registrationOpensAt: item.registrationOpensAt,
      registrationClosesAt: item.registrationClosesAt,
      startsAt: item.startsAt,
      capacity: item.capacity,
      registeredEntries: item._count.entries,
    }, now);

  const statusLabel = (status: string) => {
    const values: Record<string, string> = {
      DRAFT: labels.draft,
      PUBLISHED: labels.published,
      REGISTRATION_OPEN: labels.registrationOpen,
      REGISTRATION_CLOSED: labels.registrationClosed,
      IN_PROGRESS: labels.inProgress,
      COMPLETED: labels.completed,
      CANCELLED: labels.cancelled,
    };
    return values[status] ?? status;
  };

  const stateLabel = (state: string) => {
    const values: Record<string, string> = {
      OPEN: labels.registrationOpen,
      UPCOMING: labels.upcomingState,
      FULL: labels.full,
      CLOSED: labels.closed,
      NOT_PUBLISHED: labels.draft,
    };
    return values[state] ?? state;
  };

  const statusClass = (status: string) => {
    if (status === "DRAFT") return "tournament-badge-pending";
    if (status === "REGISTRATION_OPEN" || status === "IN_PROGRESS") {
      return "tournament-badge-open";
    }
    if (status === "PUBLISHED") return "tournament-badge-upcoming";
    return "tournament-badge-closed";
  };

  const registrationClass = (state: string) => {
    if (state === "OPEN") return "tournament-badge-open";
    if (state === "UPCOMING") return "tournament-badge-upcoming";
    if (state === "FULL") return "tournament-badge-full";
    return "tournament-badge-closed";
  };

  const runningCount = tournaments.filter(
    (item) => item.status === "IN_PROGRESS",
  ).length;

  const upcomingCount = tournaments.filter(
    (item) =>
      item.publishedAt !== null &&
      item.startsAt > now &&
      ["PUBLISHED", "REGISTRATION_OPEN", "REGISTRATION_CLOSED"].includes(
        item.status,
      ),
  ).length;

  const openCount = tournaments.filter(
    (item) => registrationState(item) === "OPEN",
  ).length;

  const participantCount = tournaments.reduce(
    (total, item) =>
      total +
      item.entries.reduce(
        (entryTotal, entry) =>
          entryTotal + entry._count.members,
        0,
      ),
    0,
  );

  const metrics = [
    { label: labels.running, value: runningCount },
    { label: labels.upcoming, value: upcomingCount },
    { label: labels.registration, value: openCount },
    { label: labels.participants, value: participantCount },
  ];

  const date = (value: Date) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(value);

  const titleOf = (item: (typeof tournaments)[number]) =>
    language === "ar"
      ? item.titleAr || item.titleEn
      : item.titleEn;

  return (
    <AdminShell
      active="tournaments"
      eyebrow={t("tournamentEyebrow")}
      title={t("tournamentTitle")}
      description={t("tournamentDesc")}
    >
      <div
        className="tournament-shell"
        dir={language === "ar" ? "rtl" : "ltr"}
        lang={language}
      >
        <div className={styles.adminPage}>
          <header className="tournament-panel">
            <div className="tournament-panel-header">
              <div>
                <p className="tournament-eyebrow">{labels.tournaments}</p>
                <h1 className="tournament-section-title">
                  {labels.overview}
                </h1>
                <p className="tournament-description">
                  {labels.overviewDescription}
                </p>
              </div>
              <Link
                className="tournament-button tournament-button-secondary"
                href="#tournament-list"
              >
                {labels.tournaments}
              </Link>
            </div>
          </header>

          <section
            className="tournament-admin-grid"
            aria-label={labels.overview}
          >
            {metrics.map((metric) => (
              <article className="tournament-stat-card" key={metric.label}>
                <span className="tournament-stat-label">{metric.label}</span>
                <strong className="tournament-stat-value">
                  {metric.value}
                </strong>
              </article>
            ))}
          </section>

          <section className="tournament-panel">
            <div className="tournament-panel-header">
              <div>
                <p className="tournament-eyebrow">{labels.tournaments}</p>
                <h2 className="tournament-section-title">
                  {labels.latest}
                </h2>
                <p className="tournament-description">
                  {labels.createDescription}
                </p>
              </div>
            </div>
            <div className="tournament-panel-body">
              <TournamentCreateForm
                communities={communities.map((community) => ({
                  id: community.id,
                  slug: community.slug,
                  name: community.name,
                  isEnabled: community.isEnabled,
                  gameName: community.game.name,
                  gameEnabled: community.game.isEnabled,
                }))}
                language={language}
              />
            </div>
          </section>

          <section className="tournament-panel" id="tournament-list">
            <div className="tournament-panel-header">
              <div>
                <p className="tournament-eyebrow">{labels.latest}</p>
                <h2 className="tournament-section-title">
                  {labels.tournaments}
                </h2>
              </div>
            </div>
            <div className="tournament-panel-body">
              <div className="tournament-table-wrap">
                <table className="tournament-table">
                  <thead>
                    <tr>
                      <th>{t("tournamentName")}</th>
                      <th>{labels.community}</th>
                      <th>{labels.mode}</th>
                      <th>{labels.status}</th>
                      <th>{labels.registrants}</th>
                      <th>{labels.capacity}</th>
                      <th>{labels.date}</th>
                      <th>{labels.open}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tournaments.map((item) => {
                      const state = registrationState(item);
                      return (
                        <tr key={item.id}>
                          <td>
                            <strong>{titleOf(item)}</strong>
                          </td>
                          <td>{item.community.name}</td>
                          <td>
                            {item.format === "SOLO"
                              ? labels.solo
                              : labels.team}
                          </td>
                          <td>
                            <div className="tournament-direction-row">
                              <span
                                className={`tournament-badge ${statusClass(item.status)}`}
                              >
                                {statusLabel(item.status)}
                              </span>
                              <span
                                className={`tournament-badge ${registrationClass(state)}`}
                              >
                                {stateLabel(state)}
                              </span>
                            </div>
                          </td>
                          <td>{item._count.entries}</td>
                          <td>{item.capacity}</td>
                          <td>{date(item.startsAt)}</td>
                          <td>
                            <Link
                              className="tournament-button tournament-button-secondary"
                              href={`/admin/tournaments/${encodeURIComponent(item.id)}`}
                            >
                              {labels.open}
                            </Link>
                          </td>
                        </tr>
                      );
                    })}

                    {tournaments.length === 0 && (
                      <tr>
                        <td colSpan={8} className="tournament-table-empty">
                          {labels.empty}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section className="tournament-grid">
            <article className="tournament-panel">
              <div className="tournament-panel-header">
                <div>
                  <p className="tournament-eyebrow">
                    {t("tournamentChecklist")}
                  </p>
                  <h2 className="tournament-section-title">
                    {t("beforeRegistration")}
                  </h2>
                  <p className="tournament-description">
                    {labels.checklistDescription}
                  </p>
                </div>
              </div>
              <div className="tournament-panel-body">
                <ul>
                  {[
                    "tournamentRule1",
                    "tournamentRule2",
                    "tournamentRule3",
                    "tournamentRule4",
                  ].map((key) => (
                    <li key={key}>
                      {t(key as Parameters<typeof uiCopy>[1])}
                    </li>
                  ))}
                </ul>
              </div>
            </article>

            <article className="tournament-panel">
              <div className="tournament-panel-header">
                <div>
                  <p className="tournament-eyebrow">{t("fairPlay")}</p>
                  <h2 className="tournament-section-title">
                    {t("fairCompetition")}
                  </h2>
                  <p className="tournament-description">
                    {labels.fairDescription}
                  </p>
                </div>
              </div>
              <div className="tournament-panel-body">
                <p>{t("fairText")}</p>
              </div>
            </article>
          </section>
        </div>
      </div>
    </AdminShell>
  );
}
