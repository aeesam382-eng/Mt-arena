import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IN_GAME_NAME_LENGTH = 40;

export async function PATCH(
  request: NextRequest,
  { params }: { params: { slug: string } },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "سجّل الدخول أولاً لتعديل ملف اللاعب." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: { inGameName?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "تعذر قراءة بيانات الطلب." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (typeof body.inGameName !== "string") {
    return NextResponse.json(
      { error: "اسم اللاعب داخل اللعبة مطلوب." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const inGameName = body.inGameName.trim();
  if (
    inGameName.length === 0 ||
    inGameName.length > MAX_IN_GAME_NAME_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(inGameName)
  ) {
    return NextResponse.json(
      { error: "يجب أن يكون اسم اللاعب من 1 إلى 40 حرفاً دون محارف تحكم." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const community = await prisma.community.findFirst({
      where: { slug: params.slug },
      select: {
        id: true,
        isEnabled: true,
        game: { select: { isEnabled: true } },
      },
    });

    if (!community || !community.isEnabled || !community.game.isEnabled) {
      return NextResponse.json(
        { error: "هذا المجتمع غير متاح حالياً." },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    const membership = await prisma.communityMember.findUnique({
      where: {
        userId_communityId: {
          userId: user.id,
          communityId: community.id,
        },
      },
      select: { status: true },
    });

    if (membership?.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "يجب أن تكون عضواً نشطاً في المجتمع لتعديل ملف اللاعب." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const profile = await prisma.playerGameProfile.findUnique({
      where: {
        userId_communityId: {
          userId: user.id,
          communityId: community.id,
        },
      },
      select: { id: true },
    });

    if (!profile) {
      return NextResponse.json(
        { error: "ملف اللاعب غير موجود في هذا المجتمع." },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    await prisma.playerGameProfile.update({
      where: { id: profile.id },
      data: { inGameName },
      select: { id: true },
    });

    return NextResponse.json(
      { status: "UPDATED", inGameName },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث ملف اللاعب حالياً. حاول لاحقاً." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
