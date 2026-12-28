import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  const invitations = await prisma.tournamentEntryMember.findMany({
    where: { userId: user.id, status: "INVITED" },
    include: {
      entry: {
        include: {
          tournament: {
            select: {
              id: true, titleEn: true, titleAr: true, format: true, teamSize: true,
              community: { select: { name: true, slug: true } },
            },
          },
          members: {
            where: { role: "CAPTAIN", status: "ACCEPTED" },
            include: { user: { select: { displayName: true } } },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ invitations }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request, { params }: { params: { memberId: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 }); }
  const accept = typeof body === "object" && body !== null && "accept" in body && body.accept === true;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const inviteRef = await tx.tournamentEntryMember.findUnique({
        where: { id: params.memberId },
        select: { tournamentId: true, userId: true, status: true },
      });
      if (!inviteRef || inviteRef.userId !== user.id || inviteRef.status !== "INVITED") throw new Error("INVITE_NOT_FOUND");
      await tx.$queryRaw`SELECT "id" FROM "Tournament" WHERE "id" = ${inviteRef.tournamentId} FOR UPDATE`;
      const invite = await tx.tournamentEntryMember.findUnique({
        where: { id: params.memberId },
        include: { entry: { include: { tournament: true, members: true } } },
      });
      if (!invite || invite.userId !== user.id || invite.status !== "INVITED") throw new Error("INVITE_NOT_FOUND");
      if (!accept) return tx.tournamentEntryMember.update({
        where: { id: invite.id }, data: { status: "DECLINED", respondedAt: new Date() },
      });

      const communityMember = await tx.communityMember.findUnique({
        where: { userId_communityId: { userId: user.id, communityId: invite.entry.tournament.communityId } },
      });
      if (!communityMember || communityMember.status !== "ACTIVE") throw new Error("ACTIVE_COMMUNITY_MEMBERSHIP_REQUIRED");
      const profile = await tx.playerGameProfile.findUnique({
        where: { userId_communityId: { userId: user.id, communityId: invite.entry.tournament.communityId } },
        select: { id: true, isVerified: true },
      });
      if (!profile || !profile.isVerified) throw new Error("VERIFIED_GAME_PROFILE_REQUIRED");

      const otherEntry = await tx.tournamentEntryMember.findFirst({
        where: { tournamentId: invite.entry.tournamentId, userId: user.id, status: "ACCEPTED", entryId: { not: invite.entryId } },
      });
      if (otherEntry) throw new Error("ALREADY_IN_ANOTHER_ENTRY");

      const accepted = invite.entry.members.filter((member) => member.status === "ACCEPTED").length;
      const pendingOthers = invite.entry.members.filter((member) => member.status === "INVITED" && member.id !== invite.id).length;
      const teamSize = invite.entry.tournament.teamSize ?? 0;
      if (accepted >= teamSize) throw new Error("TEAM_FULL");

      const updated = await tx.tournamentEntryMember.update({
        where: { id: invite.id }, data: { status: "ACCEPTED", respondedAt: new Date() },
      });
      if (accepted + 1 === teamSize && pendingOthers === 0) {
        await tx.tournamentEntry.update({ where: { id: invite.entryId }, data: { status: "REGISTERED" } });
      }
      return updated;
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ invite: result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const code = error instanceof Error ? error.message : "INVITE_RESPONSE_FAILED";
    return NextResponse.json({ error: code }, { status: code === "INVITE_NOT_FOUND" ? 404 : 409 });
  }
}
