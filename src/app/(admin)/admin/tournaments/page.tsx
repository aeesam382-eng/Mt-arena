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
    overview: "Overview",
    tournaments: "Tournaments",
    running: "Running tournaments",
    upcoming: "Upcoming published tournaments",
    registration: "Registration open",
    participants: "Registered participants",
    latest: "Latest tournaments",
    empty: "No tournaments yet.",
    open: "Open details",
    mode: "Format",
    capacity: "Capacity",
    date: "Start date",
    community: "Community",
    status: "Status",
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
    building: "Under construction",
    sections: [
      "Entries",
      "Matches",
      "Bracket",
      "Winners",
      "Publishing & content",
    ],
  },
  ar: {
    overview: "نظرة عامة",
    tournaments: "البطولات",
    running: "البطولات الجارية",
    upcoming: "البطولات القادمة المنشورة",
    registration: "التسجيل المفتوح",
    participants: "المشاركون المسجلون",
    latest: "أحدث البطولات",
    empty: "لا توجد بطولات بعد.",
    open: "فتح التفاصيل",
    mode: "النمط",
    capacity: "السعة",
    date: "موعد البداية",
    community: "المجتمع",
    status: "الحالة",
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
    building: "قيد البناء",
    sections: [
      "المشاركات",
      "المباريات",
      "البراكت",
      "الفائزون",
      "النشر والمحتوى",
    ],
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
      <div className={styles.adminPage}>
        <nav
          className={styles.toolbar}
          aria-label={labels.overview}
        >
          <div>
            <strong>{labels.overview}</strong>
          </div>
          <div>
            <Link href="#tournament-list">
              {labels.tournaments}
            </Link>
          </div>
        </nav>

        <section
          id="overview"
          className={styles.metrics}
          aria-label={labels.overview}
        >
          {metrics.map((metric) => (
            <article
              className={styles.metric}
              key={metric.label}
            >
              <span>{metric.label}</span>
              <strong>{metric.value}</strong>
            </article>
          ))}
        </section>

        <section className={styles.section}>
          <div className={styles.sectionTitle}>
            <div>
              <p className={styles.eyebrow}>
                {labels.latest}
              </p>
              <h2>{labels.tournaments}</h2>
            </div>
          </div>

          <div className={styles.tableWrap} id="tournament-list">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{t("tournamentName")}</th>
                  <th>{labels.community}</th>
                  <th>{labels.mode}</th>
                  <th>{labels.status}</th>
                  <th>{labels.capacity}</th>
                  <th>{labels.date}</th>
                  <th>{labels.open}</th>
                </tr>
              </thead>
              <tbody>
                {tournaments.map((item) => (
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
                      <span className={`${styles.state} ${
                        item.status === "DRAFT"
                          ? styles.draft
                          : item.status === "REGISTRATION_OPEN"
                            ? styles.scheduled
                            : styles.pending
                      }`}>
                        {statusLabel(item.status)}
                      </span>
                      <small>
                        {" "}
                        · {stateLabel(registrationState(item))}
                      </small>
                    </td>
                    <td>
                      {item._count.entries} / {item.capacity}
                    </td>
                    <td>{date(item.startsAt)}</td>
                    <td>
                      <Link
                        href={`/admin/tournaments/${encodeURIComponent(item.id)}`}
                      >
                        {labels.open}
                      </Link>
                    </td>
                  </tr>
                ))}

                {tournaments.length === 0 && (
                  <tr>
                    <td colSpan={7}>{labels.empty}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.panel}>
            <p className={styles.eyebrow}>
              {labels.building}
            </p>
            <h2>
              {language === "ar"
                ? "أقسام إدارة البطولة"
                : "Tournament management sections"}
            </h2>
            <div className={styles.offerGrid}>
              {labels.sections.map((section) => (
                <article className={styles.offer} key={section}>
                  <h3>{section}</h3>
                  <span className={styles.disabledAction}>
                    {labels.building}
                  </span>
                </article>
              ))}
            </div>
          </div>
        </section>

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

        <section className={styles.twoCols}>
          <article className={styles.panel}>
            <p className={styles.eyebrow}>
              {t("tournamentChecklist")}
            </p>
            <h2>{t("beforeRegistration")}</h2>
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
          </article>

          <article className={styles.panel}>
            <p className={styles.eyebrow}>
              {t("fairPlay")}
            </p>
            <h2>{t("fairCompetition")}</h2>
            <p>{t("fairText")}</p>
          </article>
        </section>
      </div>
    </AdminShell>
  );
}
