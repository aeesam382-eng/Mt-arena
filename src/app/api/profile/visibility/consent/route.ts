import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 }); }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  const data = body as Record<string, unknown>;
  if (typeof data.communityId !== "string" || typeof data.allowPublicProfile !== "boolean" || typeof data.allowImage !== "boolean") {
    return NextResponse.json({ error: "INVALID_CONSENT" }, { status: 400 });
  }
  try {
    const result = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const previous = await tx.profileVisibilityConsent.findUnique({
        where: { userId_communityId: { userId: user.id, communityId: data.communityId as string } },
      });
      const withdrawingImage = previous?.allowImage === true && data.allowImage === false;
      const consent = await tx.profileVisibilityConsent.upsert({
        where: { userId_communityId: { userId: user.id, communityId: data.communityId as string } },
        create: {
          userId: user.id, communityId: data.communityId as string,
          allowPublicProfile: data.allowPublicProfile, allowImage: data.allowImage,
          consentedAt: data.allowImage || data.allowPublicProfile ? now : null,
          withdrawnAt: null,
        },
        update: {
          allowPublicProfile: data.allowPublicProfile, allowImage: data.allowImage,
          consentedAt: data.allowImage || data.allowPublicProfile ? now : previous?.consentedAt,
          withdrawnAt: withdrawingImage ? now : data.allowImage ? null : previous?.withdrawnAt,
        },
      });
      if (withdrawingImage) {
        await tx.consentWithdrawalEvent.create({
          data: { userId: user.id, communityId: data.communityId as string, imageVersion: previous?.imageVersion ?? null },
        });
        await tx.scheduledMediaReference.updateMany({
          where: {
            userId: user.id,
            communityId: data.communityId as string,
            status: { in: ["DRAFT", "SCHEDULED", "PUBLISHING"] },
          },
          data: {
            status: "CANCELLED",
            cancelledAt: now,
            cancellationReason: "IMAGE_CONSENT_WITHDRAWN",
          },
        });
      }
      return consent;
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ consent: result }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "CONSENT_UPDATE_FAILED" }, { status: 409 });
  }
}
