import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import {
  deletePrivateBlob,
  isOwnedPrivateBlobUrl,
  PrivateBlobUploadError,
  readPrivateBlob,
  uploadPrivateBlob,
} from "@/lib/vercel-blob-rest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_AVATAR_BYTES = 1024 * 1024;
const MAX_DIMENSION = 512;
const MAX_PIXELS = 262144;

type ImageInfo = {
  contentType: "image/webp" | "image/jpeg";
  width: number;
  height: number;
};

type UploadStage =
  | "form_parse"
  | "profile_lookup"
  | "blob_upload"
  | "db_update"
  | "blob_cleanup";

const SAFE_ERROR_NAMES = new Set([
  "Error",
  "TypeError",
  "RangeError",
  "PrismaClientKnownRequestError",
  "PrismaClientUnknownRequestError",
  "PrismaClientInitializationError",
  "PrismaClientValidationError",
]);

const SAFE_BLOB_CODES = new Set([
  "BLOB_NOT_CONFIGURED",
  "BLOB_INVALID_PATHNAME",
  "BLOB_UPLOAD_FAILED",
  "BLOB_UPLOAD_INVALID_RESPONSE",
  "BLOB_INVALID_PRIVATE_URL",
  "BLOB_DELETE_FAILED",
]);

function safeExceptionType(error: unknown): string {
  if (!(error instanceof Error)) return "UnknownError";
  return SAFE_ERROR_NAMES.has(error.name) ? error.name : "OtherError";
}

function safeDiagnosticCode(error: unknown, stage: UploadStage): string {
  if (error instanceof Error && SAFE_BLOB_CODES.has(error.message)) {
    return error.message;
  }
  switch (stage) {
    case "form_parse":
      return "AVATAR_FORM_PARSE_FAILED";
    case "profile_lookup":
      return "AVATAR_PROFILE_LOOKUP_FAILED";
    case "blob_upload":
      return "AVATAR_BLOB_UPLOAD_FAILED";
    case "db_update":
      return "AVATAR_PROFILE_UPDATE_FAILED";
    case "blob_cleanup":
      return "AVATAR_BLOB_CLEANUP_FAILED";
  }
}

function logAvatarFailure(
  event: "avatar_upload_failed" | "avatar_cleanup_failed",
  stage: UploadStage,
  error: unknown,
  requestId: string,
  stageDurationMs: number,
  completedStageDurationsMs: Partial<Record<UploadStage, number>>,
) {
  const blobError =
    error instanceof PrivateBlobUploadError ? error : null;

  console.error(
    JSON.stringify({
      event,
      stage,
      diagnosticCode:
        blobError?.diagnosticCode ?? safeDiagnosticCode(error, stage),
      exceptionType: safeExceptionType(error),
      requestId: blobError?.requestId ?? requestId,
      ...(blobError
        ? {
            httpStatus: blobError.httpStatus,
            attempt: blobError.attempt,
          }
        : {}),
      stageDurationMs,
      completedStageDurationsMs,
    }),
  );
}

function readUInt24LE(bytes: Buffer, offset: number) {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function inspectJpeg(bytes: Buffer): ImageInfo | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 3 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 1 >= bytes.length) return null;
    const segmentLength = bytes.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) return null;
    const isStartOfFrame =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isStartOfFrame) {
      if (segmentLength < 7) return null;
      const height = bytes.readUInt16BE(offset + 3);
      const width = bytes.readUInt16BE(offset + 5);
      return width > 0 && height > 0
        ? { contentType: "image/jpeg", width, height }
        : null;
    }
    offset += segmentLength;
  }
  return null;
}

function inspectWebp(bytes: Buffer): ImageInfo | null {
  if (
    bytes.length < 30 ||
    bytes.toString("ascii", 0, 4) !== "RIFF" ||
    bytes.toString("ascii", 8, 12) !== "WEBP"
  ) return null;

  const chunk = bytes.toString("ascii", 12, 16);
  if (chunk === "VP8X" && bytes.length >= 30) {
    return {
      contentType: "image/webp",
      width: readUInt24LE(bytes, 24) + 1,
      height: readUInt24LE(bytes, 27) + 1,
    };
  }
  if (chunk === "VP8 " && bytes.length >= 30) {
    for (let i = 20; i + 9 < bytes.length; i++) {
      if (bytes[i] === 0x9d && bytes[i + 1] === 0x01 && bytes[i + 2] === 0x2a) {
        const width = bytes.readUInt16LE(i + 3) & 0x3fff;
        const height = bytes.readUInt16LE(i + 5) & 0x3fff;
        return width > 0 && height > 0
          ? { contentType: "image/webp", width, height }
          : null;
      }
    }
  }
  if (chunk === "VP8L" && bytes.length >= 25 && bytes[20] === 0x2f) {
    const b1 = bytes[21], b2 = bytes[22], b3 = bytes[23], b4 = bytes[24];
    const width = 1 + (((b2 & 0x3f) << 8) | b1);
    const height = 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6));
    return { contentType: "image/webp", width, height };
  }
  return null;
}

function inspectImage(bytes: Buffer): ImageInfo | null {
  return inspectWebp(bytes) ?? inspectJpeg(bytes);
}

async function findActivePlayerProfile(userId: string, slug: string) {
  const community = await prisma.community.findFirst({
    where: { slug, isEnabled: true, game: { isEnabled: true } },
    select: { id: true },
  });
  if (!community) return null;

  const membership = await prisma.communityMember.findUnique({
    where: { userId_communityId: { userId, communityId: community.id } },
    select: { status: true },
  });
  if (membership?.status !== "ACTIVE") return null;

  const profile = await prisma.playerGameProfile.findUnique({
    where: { userId_communityId: { userId, communityId: community.id } },
    select: { id: true, avatarUrl: true },
  });
  return profile ? { communityId: community.id, profile } : null;
}

export async function POST(
  request: NextRequest,
  { params }: { params: { slug: string } },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "سجّل الدخول أولاً لتحديث الصورة الشخصية." },
      { status: 401 },
    );
  }

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_AVATAR_BYTES + 64 * 1024) {
    return NextResponse.json(
      { error: "حجم الطلب أكبر من الحد المسموح." },
      { status: 413 },
    );
  }

  let stage: UploadStage = "form_parse";
  let stageStartedAt = Date.now();
  const completedStageDurationsMs: Partial<Record<UploadStage, number>> = {};
  const requestId = randomUUID();

  const beginStage = (nextStage: UploadStage) => {
    completedStageDurationsMs[stage] = Math.max(0, Date.now() - stageStartedAt);
    stage = nextStage;
    stageStartedAt = Date.now();
  };

  try {
    const form = await request.formData();
    const file = form.get("avatar");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "اختر صورة شخصية صالحة." }, { status: 400 });
    }
    if (file.size < 1 || file.size > MAX_AVATAR_BYTES) {
      return NextResponse.json(
        { error: "يجب ألا يتجاوز حجم الصورة 1 ميجابايت." },
        { status: 413 },
      );
    }
    if (file.type !== "image/webp" && file.type !== "image/jpeg") {
      return NextResponse.json(
        { error: "الصيغ المدعومة بعد المعالجة هي WebP وJPEG فقط." },
        { status: 415 },
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const image = inspectImage(bytes);
    if (!image || image.contentType !== file.type) {
      return NextResponse.json(
        { error: "محتوى الصورة لا يطابق نوع الملف المعلن أو أنه تالف." },
        { status: 415 },
      );
    }
    if (
      image.width < 1 ||
      image.height < 1 ||
      image.width > MAX_DIMENSION ||
      image.height > MAX_DIMENSION ||
      image.width * image.height > MAX_PIXELS
    ) {
      return NextResponse.json(
        { error: "يجب ألا تتجاوز أبعاد الصورة 512×512 بكسل (262144 بكسل إجمالاً)." },
        { status: 400 },
      );
    }

    beginStage("profile_lookup");
    const found = await findActivePlayerProfile(user.id, params.slug);
    if (!found) {
      return NextResponse.json(
        { error: "ملف اللاعب غير متاح أو أن عضويتك ليست نشطة." },
        { status: 404 },
      );
    }

    const extension = image.contentType === "image/webp" ? "webp" : "jpg";
    const pathname = `player-avatars/${user.id}/${randomUUID()}.${extension}`;
    beginStage("blob_upload");
    const uploadedUrl = await uploadPrivateBlob({
      bytes: new Uint8Array(bytes),
      contentType: image.contentType,
      pathname,
      requestId,
    });

    beginStage("db_update");
    await prisma.playerGameProfile.update({
      where: { id: found.profile.id },
      data: { avatarUrl: uploadedUrl },
    });

    if (
      found.profile.avatarUrl &&
      isOwnedPrivateBlobUrl(found.profile.avatarUrl)
    ) {
      beginStage("blob_cleanup");
      try {
        await deletePrivateBlob(found.profile.avatarUrl);
      } catch (error) {
        logAvatarFailure(
          "avatar_cleanup_failed",
          stage,
          error,
          requestId,
          Math.max(0, Date.now() - stageStartedAt),
          completedStageDurationsMs,
        );
      }
    }

    return NextResponse.json(
      { success: true },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logAvatarFailure(
      "avatar_upload_failed",
      stage,
      error,
      requestId,
      Math.max(0, Date.now() - stageStartedAt),
      completedStageDurationsMs,
    );
    return NextResponse.json(
      {
        error: "تعذر تحديث الصورة الشخصية حالياً. حاول لاحقاً.",
        diagnosticCode: "AVATAR_UPLOAD_FAILED",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function GET(
  _request: NextRequest,
  { params }: { params: { slug: string } },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "يلزم تسجيل الدخول لعرض الصورة." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const found = await findActivePlayerProfile(user.id, params.slug);
    if (
      !found?.profile.avatarUrl ||
      !isOwnedPrivateBlobUrl(found.profile.avatarUrl)
    ) {
      return new NextResponse(null, {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const response = await readPrivateBlob(found.profile.avatarUrl);
    if (!response.ok || !response.body) {
      return new NextResponse(null, {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const contentType = response.headers.get("content-type");
    if (contentType !== "image/webp" && contentType !== "image/jpeg") {
      return new NextResponse(null, {
        status: 415,
        headers: { "Cache-Control": "no-store" },
      });
    }

    return new NextResponse(response.body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        Vary: "Cookie",
      },
    });
  } catch {
    return new NextResponse(null, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
