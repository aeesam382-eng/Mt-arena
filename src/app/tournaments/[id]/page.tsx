import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-session";
import { getRequestLanguage } from "@/lib/request-language";
import { prisma } from "@/lib/prisma";
import { getTournamentRegistrationState } from "@/lib/tournaments/registration-service";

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
        registered: "مسجل", pending: "قيد اكتمال الفريق", invited: "لديك دعوة إلى هذا الفريق",
        notJoined: "لم تسجل في هذه البطولة", manage: "إدارة المشاركة", signIn: "سجّل الدخول للمشاركة",
        disqualified: "تم استبعاد مشاركتك", disqualificationReason: "سبب الاستبعاد",
        upcoming: "قريباً", open: "التسجيل مفتوح", full: "اكتمل العدد", closed: "التسجيل مغلق",
        inProgress: "جارية", completed: "مكتملة", cancelled: "ملغاة", published: "منشورة",
        captain: "قائد", member: "عضو", noRules: "لم تُضف قواعد بعد.", noPrizes: "لم تُعلن جوائز لهذه البطولة بعد.",
        noParticipants: "لا يوجد مشاركون مسجلون بعد.", solo: "فردي", team: "فرق",
      }
    : {
        back: "Back to tournaments", status: "Status", schedule: "Schedule", opens: "Registration opens",
        closes: "Registration closes", starts: "Tournament starts", ends: "Ends", prizes: "Prizes",
        rules: "Rules", participants: "Participants", teams: "Teams", capacity: "Capacity",
        registered: "Registered", pending: "Team roster pending", invited: "You have been invited to this team",
        notJoined: "You are not registered for this tournament", manage: "Manage participation", signIn: "Sign in to participate",
        disqualified: "Your entry has been disqualified", disqualificationReason: "Disqualification reason",
        upcoming: "Upcoming", open: "Registration open", full: "Full", closed: "Registration closed",
        inProgress: "In progress", completed: "Completed", cancelled: "Cancelled", published: "Published",
        captain: "Captain", member: "Member", noRules: "Rules have not been added yet.", noPrizes: "No prizes have been announced yet.",
        noParticipants: "No registered participants yet.", solo: "Solo", team: "Team",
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

  const ownMember = user
    ? await prisma.tournamentEntryMember.findFirst({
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
    : null;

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

  return (
    <main dir={isArabic ? "rtl" : "ltr"} lang={locale} style={{ minHeight: "100vh", background: "#0a0a0c", color: "#f5f7fc", padding: "28px 18px 64px" }}>
      <div style={{ maxWidth: 1040, margin: "0 auto" }}>
        <Link href="/tournaments" style={{ color: "#f5d76e", textDecoration: "none", fontSize: 14 }}>← {copy.back}</Link>
        <header style={{ marginTop: 24, padding: "28px 0", borderBottom: "1px solid #ffffff22" }}>
          <p style={{ color: "#d4af37", letterSpacing: ".12em", fontSize: 11, margin: 0 }}>{tournament.community.name} · {tournament.community.game.name} · {tournament.format === "SOLO" ? copy.solo : copy.team}</p>
          <h1 style={{ color: "#f5d76e", fontSize: "clamp(30px, 6vw, 52px)", margin: "12px 0" }}>{title}</h1>
          <p style={{ color: "#aab7ca", lineHeight: 1.8, whiteSpace: "pre-wrap" }}>{description}</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 18 }}>
            <span style={{ border: "1px solid #d4af3777", borderRadius: 999, padding: "7px 12px", color: "#f5d76e" }}>{copy.status}: {statusLabel}</span>
            <span style={{ border: "1px solid #ffffff33", borderRadius: 999, padding: "7px 12px", color: "#d8deea" }}>{stateLabel}</span>
          </div>
        </header>

        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 14, marginTop: 22 }}>
          <article style={panel}><h2 style={heading}>{copy.schedule}</h2>
            {tournament.registrationOpensAt && <p>{copy.opens}: {date(tournament.registrationOpensAt)}</p>}
            <p>{copy.closes}: {date(tournament.registrationClosesAt)}</p>
            <p>{copy.starts}: {date(tournament.startsAt)}</p>
            {tournament.endsAt && <p>{copy.ends}: {date(tournament.endsAt)}</p>}
          </article>
          <article style={panel}><h2 style={heading}>{copy.capacity}</h2>
            <p style={{ fontSize: 28, color: "#f5d76e", fontWeight: 800, margin: "10px 0" }}>{tournament._count.entries} / {tournament.capacity}</p>
            <p style={{ color: "#aab7ca" }}>{tournament.format === "TEAM" ? copy.team : copy.solo}{tournament.teamSize ? ` · ${tournament.teamSize}` : ""}</p>
          </article>
          <article style={panel}><h2 style={heading}>{copy.prizes}</h2>
            {prizes.length ? <ul style={{ paddingInlineStart: 20, lineHeight: 1.9 }}>{prizes.map((line, index) => <li key={index}>{line}</li>)}</ul> : <p>{copy.noPrizes}</p>}
          </article>
        </section>

        <section style={{ ...panel, marginTop: 14 }}>
          <h2 style={heading}>{copy.rules}</h2>
          <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.9, color: "#d8deea" }}>{rules || copy.noRules}</p>
        </section>

        <section style={{ ...panel, marginTop: 14 }}>
          <h2 style={heading}>{tournament.format === "TEAM" ? copy.teams : copy.participants}</h2>
          {tournament.entries.length === 0 ? <p>{copy.noParticipants}</p> : (
            <div style={{ display: "grid", gap: 12 }}>
              {tournament.entries.map((entry) => (
                <article key={entry.id} style={{ border: "1px solid #ffffff1c", borderRadius: 9, padding: 14 }}>
                  {tournament.format === "TEAM" && <h3 style={{ margin: "0 0 8px", color: "#f5d76e" }}>{entry.teamName || copy.team}</h3>}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {entry.members.map((member, index) => (
                      <span key={index} style={{ color: "#d8deea", background: "#ffffff0b", borderRadius: 6, padding: "6px 9px" }}>
                        {member.user.displayName} · {member.role === "CAPTAIN" ? copy.captain : copy.member}
                      </span>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section style={{ ...panel, marginTop: 14 }}>
          <h2 style={heading}>{copy.status}</h2>
          <p style={{ color: "#d8deea" }}>{ownState}</p>
          {ownMember?.status === "ACCEPTED" && ownMember.entry.status === "DISQUALIFIED" && safeOwnDisqualificationReason && (
            <p style={{ color: "#f5d76e", lineHeight: 1.8 }}>
              <strong>{copy.disqualificationReason}: </strong>{safeOwnDisqualificationReason}
            </p>
          )}
          {ownMember?.status !== "INVITED" && (
            <Link href={participationHref} style={actionLink}>{user ? copy.manage : copy.signIn}</Link>
          )}
        </section>
      </div>
    </main>
  );
}

const panel = { background: "linear-gradient(145deg,#171923,#0e0f14)", border: "1px solid #ffffff22", borderRadius: 12, padding: 20 };
const heading = { color: "#f5d76e", fontSize: 18, margin: "0 0 12px" };
const actionLink = { display: "inline-block", marginTop: 8, padding: "11px 18px", borderRadius: 8, background: "#d4af37", color: "#111", fontWeight: 800, textDecoration: "none" };
