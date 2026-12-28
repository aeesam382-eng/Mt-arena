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
  const communityId = data.communityId;
  const allowPublicProfile = data.allowPublicProfile;
  const allowImage = data.allowImage;
  try {
    const result = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const previous = await tx.profileVisibilityConsent.findUnique({
        where: { userId_communityId: { userId: user.id, communityId: communityId } },
      });
      const withdrawingImage = previous?.allowImage === true && allowImage === false;
      const consent = await tx.profileVisibilityConsent.upsert({
        where: { userId_communityId: { userId: user.id, communityId: communityId } },
        create: {
          userId: user.id, communityId: communityId,
          allowPublicProfile: allowPublicProfile, allowImage: allowImage,
          consentedAt: allowImage || allowPublicProfile ? now : null,
          withdrawnAt: null,
        },
        update: {
          allowPublicProfile: allowPublicProfile, allowImage: allowImage,
          consentedAt: allowImage || allowPublicProfile ? now : previous?.consentedAt,
          withdrawnAt: withdrawingImage ? now : allowImage ? null : previous?.withdrawnAt,
        },
      });
      if (withdrawingImage) {
        await tx.consentWithdrawalEvent.create({
          data: { userId: user.id, communityId: communityId, imageVersion: previous?.imageVersion ?? null },
        });
        await tx.scheduledMediaReference.updateMany({
          where: {
            userId: user.id,
            communityId: communityId,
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
