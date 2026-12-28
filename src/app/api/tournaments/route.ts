import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";
export async function GET() {
  const tournaments = await prisma.tournament.findMany({
    where: { status: { in: ["PUBLISHED", "REGISTRATION_OPEN"] }, community: { isEnabled: true, game: { isEnabled: true } } },
    orderBy: [{ startsAt: "asc" }, { createdAt: "desc" }],
    include: { community: { select: { slug: true, name: true } }, _count: { select: { entries: { where: { status: { in: ["PENDING_ROSTER", "REGISTERED"] } } } } } },
  });
  const now = new Date();
  const visible = tournaments.filter(t => t.status === "REGISTRATION_OPEN" || (t.publishedAt && t.registrationOpensAt && now < t.registrationOpensAt));
  return NextResponse.json({ tournaments: visible }, { headers: { "Cache-Control": "no-store" } });
}
