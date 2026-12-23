import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const playerIdPattern = /^\d{5,20}$/;

export async function POST(
  request: NextRequest,
  { params }: { params: { slug: string } },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "سجّل الدخول أولاً للانضمام إلى المجتمع." }, { status: 401 });
  }

  let body: { playerId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "تعذر قراءة الطلب." }, { status: 400 });
  }

  try {
    const community = await prisma.community.findFirst({
      where: { slug: params.slug },
      select: {
        id: true,
        slug: true,
        isEnabled: true,
        isRegistrationOpen: true,
        game: { select: { slug: true, isEnabled: true } },
      },
    });
    if (!community || !community.isEnabled || !community.game.isEnabled) {
      return NextResponse.json({ error: "هذا المجتمع غير متاح حالياً." }, { status: 404 });
    }

    const existingMembership = await prisma.communityMember.findUnique({
      where: { userId_communityId: { userId: user.id, communityId: community.id } },
      select: { status: true },
    });
    if (existingMembership && ["SUSPENDED", "LEFT"].includes(existingMembership.status)) {
      return NextResponse.json({ error: "لا يمكن إكمال الانضمام من حالة العضوية الحالية. تواصل مع الدعم." }, { status: 409 });
    }

    if (!community.isRegistrationOpen) {
      await prisma.communityMember.upsert({
        where: { userId_communityId: { userId: user.id, communityId: community.id } },
        create: { userId: user.id, communityId: community.id, status: "PENDING" },
        update: {},
      });
      return NextResponse.json({ status: existingMembership?.status === "ACTIVE" ? "ALREADY_MEMBER" : "WAITLISTED" });
    }

    const playerId = String(body.playerId ?? "").trim();
    if (!playerIdPattern.test(playerId)) {
      return NextResponse.json({ error: "أدخل معرّف اللاعب الصحيح المكوّن من 5 إلى 20 رقماً." }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      const currentProfile = await tx.playerGameProfile.findUnique({
        where: { userId_gameSlug: { userId: user.id, gameSlug: community.game.slug } },
        select: { communityId: true, playerId: true },
      });
      if (currentProfile && (currentProfile.communityId !== community.id || currentProfile.playerId !== playerId)) {
        throw new Error("PLAYER_PROFILE_CONFLICT");
      }

      if (!currentProfile) {
        await tx.playerGameProfile.create({
          data: {
            userId: user.id,
            gameSlug: community.game.slug,
            playerId,
            communityId: community.id,
            isVerified: false,
          },
        });
      }

      await tx.communityMember.upsert({
        where: { userId_communityId: { userId: user.id, communityId: community.id } },
        create: { userId: user.id, communityId: community.id, status: "ACTIVE" },
        update: { status: "ACTIVE" },
      });
    });

    return NextResponse.json({ status: "JOINED" }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "PLAYER_PROFILE_CONFLICT") {
      return NextResponse.json({ error: "لديك ملف لاعب مرتبط بمعرّف أو مجتمع آخر لهذه اللعبة." }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "معرّف اللاعب مستخدم بالفعل داخل هذا المجتمع أو اللعبة." }, { status: 409 });
    }
    return NextResponse.json({ error: "تعذر إكمال الانضمام حالياً. حاول لاحقاً." }, { status: 503 });
  }
}
