import { prisma } from "@/lib/prisma";
import { COMMUNITY_ORDER } from "@/lib/communities/registry";

const ACTIVE_USER = {
  status: "ACTIVE" as const,
  emailVerifiedAt: { not: null },
};

const utcStart = (d: Date) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

const unique = (ids: string[]) => new Set(ids).size;

export type CommunityMetric = {
  members: number;
  onlineNow: number;
  activeToday: number;
  activeWeek: number;
};

export type LobbyMetrics = {
  totalMembers: number;
  onlineNow: number;
  activeToday: number;
  activeWeek: number;
  communities: Record<string, CommunityMetric>;
};

async function activityCounts(
  userIds: string[],
  today: Date,
  week: Date,
  now: Date
) {
  if (!userIds.length) {
    return { activeToday: 0, activeWeek: 0 };
  }

  const sessions = await prisma.session.findMany({
    where: {
      userId: { in: userIds },
      lastSeenAt: { gte: week, lte: now },
    },
    select: {
      userId: true,
      lastSeenAt: true,
    },
  });

  return {
    activeToday: unique(
      sessions
        .filter((session) => session.lastSeenAt !== null && session.lastSeenAt >= today)
        .map((session) => session.userId)
    ),
    activeWeek: unique(
      sessions.filter((session) => session.lastSeenAt !== null).map((session) => session.userId)
    ),
  };
}

export async function getLobbyMetrics(): Promise<LobbyMetrics> {
  const now = new Date();
  const today = utcStart(now);
  const week = new Date(now.getTime() - 7 * 86400000);

  const [
    platformMembers,
    online,
    weekSessions,
    communities,
  ] = await Promise.all([
    prisma.communityMember.findMany({
      where: {
        status: "ACTIVE",
        user: ACTIVE_USER,
      },
      select: {
        userId: true,
      },
      distinct: ["userId"],
    }),

    prisma.session.findMany({
      where: {
        revokedAt: null,
        expiresAt: { gt: now },
        lastSeenAt: {
          gte: new Date(now.getTime() - 150000),
          lte: now,
        },
        user: {
          ...ACTIVE_USER,
          hidePresence: false,
        },
      },
      select: {
        userId: true,
      },
    }),

    prisma.session.findMany({
      where: {
        lastSeenAt: { gte: week, lte: now },
        user: ACTIVE_USER,
      },
      select: {
        userId: true,
        lastSeenAt: true,
      },
    }),

    prisma.community.findMany({
      where: {
        slug: { in: [...COMMUNITY_ORDER] },
      },
      select: {
        id: true,
        slug: true,
        members: {
          where: {
            status: "ACTIVE",
            user: ACTIVE_USER,
          },
          select: {
            userId: true,
          },
        },
      },
    }),
  ]);

  const communityUserIds = [
    ...new Set(communities.flatMap((community) =>
      community.members.map((member) => member.userId)
    )),
  ];

  const [communitySessions, communityOnlineSessions] = communityUserIds.length
    ? await Promise.all([
        prisma.session.findMany({
          where: {
            userId: { in: communityUserIds },
            lastSeenAt: { gte: week, lte: now },
          },
          select: { userId: true, lastSeenAt: true },
        }),
        prisma.session.findMany({
          where: {
            userId: { in: communityUserIds },
            revokedAt: null,
            expiresAt: { gt: now },
            lastSeenAt: { gte: new Date(now.getTime() - 150000), lte: now },
            user: { ...ACTIVE_USER, hidePresence: false },
          },
          select: { userId: true },
        }),
      ])
    : [[], []];

  const onlineByUser = new Set(communityOnlineSessions.map((session) => session.userId));

  const activityByUser = new Map<
    string,
    { activeToday: boolean; activeWeek: boolean }
  >();

  for (const session of communitySessions) {
    if (session.lastSeenAt === null) {
      continue;
    }

    const activity = activityByUser.get(session.userId) ?? {
      activeToday: false,
      activeWeek: false,
    };

    activity.activeWeek = true;

    if (session.lastSeenAt >= today) {
      activity.activeToday = true;
    }

    activityByUser.set(session.userId, activity);
  }

  const result: Record<string, CommunityMetric> = {};

  for (const community of communities) {
    const ids = community.members.map((member) => member.userId);

    result[community.slug] = {
      members: unique(ids),
      onlineNow: unique(ids.filter((id) => onlineByUser.has(id))),
      activeToday: unique(
        ids.filter((id) => activityByUser.get(id)?.activeToday)
      ),
      activeWeek: unique(
        ids.filter((id) => activityByUser.get(id)?.activeWeek)
      ),
    };
  }

  return {
    totalMembers: platformMembers.length,
    onlineNow: unique(online.map((session) => session.userId)),
    activeToday: unique(
      weekSessions
        .filter((session) => session.lastSeenAt !== null && session.lastSeenAt >= today)
        .map((session) => session.userId)
    ),
    activeWeek: unique(
      weekSessions.filter((session) => session.lastSeenAt !== null).map((session) => session.userId)
    ),
    communities: result,
  };
}

export async function getCommunityMetrics(
  communityId: string
): Promise<CommunityMetric> {
  const now = new Date();
  const today = utcStart(now);
  const week = new Date(now.getTime() - 7 * 86400000);

  const members = await prisma.communityMember.findMany({
    where: {
      communityId,
      status: "ACTIVE",
      user: ACTIVE_USER,
    },
    select: {
      userId: true,
    },
  });

  const ids = members.map((member) => member.userId);
  const [activity, onlineSessions] = await Promise.all([
    activityCounts(ids, today, week, now),
    ids.length
      ? prisma.session.findMany({
          where: {
            userId: { in: ids },
            revokedAt: null,
            expiresAt: { gt: now },
            lastSeenAt: { gte: new Date(now.getTime() - 150000), lte: now },
            user: { ...ACTIVE_USER, hidePresence: false },
          },
          select: { userId: true },
        })
      : Promise.resolve([]),
  ]);

  return {
    members: unique(ids),
    onlineNow: unique(onlineSessions.map((session) => session.userId)),
    ...activity,
  };
}