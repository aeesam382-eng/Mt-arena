"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";

type Props = {
  communitySlug: string;
  initialInGameName: string;
  hasAvatar: boolean;
};

const MAX_AVATAR_BYTES = 1024 * 1024;
const MAX_AVATAR_DIMENSION = 512;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

function canvasToBlob(canvas: HTMLCanvasElement, type: "image/webp" | "image/jpeg") {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("تعذر تجهيز الصورة. جرّب صورة أخرى."));
    }, type, 0.88);
  });
}

async function prepareAvatar(file: File): Promise<File> {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type as (typeof ACCEPTED_IMAGE_TYPES)[number])) {
    throw new Error("الصيغ المدعومة هي JPEG وPNG وWebP فقط.");
  }
  if (file.size > MAX_AVATAR_BYTES) {
    throw new Error("يجب ألا يتجاوز حجم الصورة الأصلية 1 ميجابايت.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = objectUrl;
    try {
      await image.decode();
    } catch {
      throw new Error("ملف الصورة غير صالح.");
    }

    if (!image.naturalWidth || !image.naturalHeight) {
      throw new Error("ملف الصورة غير صالح.");
    }

    const scale = Math.min(
      1,
      MAX_AVATAR_DIMENSION / image.naturalWidth,
      MAX_AVATAR_DIMENSION / image.naturalHeight,
    );
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) throw new Error("المتصفح لا يدعم معالجة الصورة.");

    context.drawImage(image, 0, 0, width, height);

    // Re-encoding pixels through Canvas strips source metadata such as EXIF.
    let outputType: "image/webp" | "image/jpeg" = "image/webp";
    let output = await canvasToBlob(canvas, outputType);
    if (output.type !== "image/webp") {
      outputType = "image/jpeg";
      output = await canvasToBlob(canvas, outputType);
    }
    if (output.type !== outputType) {
      throw new Error("تعذر تحويل الصورة إلى WebP أو JPEG.");
    }
    if (output.size > MAX_AVATAR_BYTES) {
      throw new Error("حجم الصورة بعد المعالجة أكبر من 1 ميجابايت.");
    }

    const extension = outputType === "image/webp" ? "webp" : "jpg";
    return new File([output], `player-avatar.${extension}`, {
      type: outputType,
      lastModified: Date.now(),
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export default function PlayerProfileEditor({
  communitySlug,
  initialInGameName,
  hasAvatar,
}: Props) {
  const router = useRouter();
  const [inGameName, setInGameName] = useState(initialInGameName);
  const [avatarSelected, setAvatarSelected] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const basePath = `/api/communities/${encodeURIComponent(communitySlug)}/player`;

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");

    const normalizedName = inGameName.trim();
    if (!normalizedName || normalizedName.length > 40) {
      setError("أدخل اسمًا داخل اللعبة من 1 إلى 40 حرفًا.");
      return;
    }

    setSavingName(true);
    try {
      const response = await fetch(basePath, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inGameName: normalizedName }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.error || "تعذر حفظ اسم اللاعب.");
      }
      setInGameName(normalizedName);
      router.refresh();
      setMessage("تم حفظ اسم اللاعب داخل اللعبة.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "حدث خطأ غير متوقع.");
    } finally {
      setSavingName(false);
    }
  }

  async function uploadAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setMessage("");
    setError("");
    setUploadingAvatar(true);
    try {
      const prepared = await prepareAvatar(file);
      const body = new FormData();
      body.append("avatar", prepared);

      const response = await fetch(`${basePath}/avatar`, {
        method: "POST",
        body,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.error || "تعذر رفع الصورة الشخصية.");
      }
      setAvatarSelected(true);
      router.refresh();
      setMessage("تم تحديث الصورة الشخصية.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "حدث خطأ غير متوقع.");
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <section aria-labelledby="player-editor-title" className="player-profile-editor">
      <h2 id="player-editor-title">تعديل ملف اللاعب</h2>

      <form onSubmit={saveProfile}>
        <label htmlFor="player-in-game-name">اسم اللاعب داخل اللعبة</label>
        <input
          id="player-in-game-name"
          name="inGameName"
          type="text"
          value={inGameName}
          onChange={(event) => setInGameName(event.target.value)}
          maxLength={40}
          autoComplete="nickname"
          required
        />
        <button type="submit" disabled={savingName || uploadingAvatar}>
          {savingName ? "جارٍ الحفظ…" : "حفظ الاسم"}
        </button>
      </form>

      <div>
        <label htmlFor="player-avatar">الصورة الشخصية</label>
        <p>JPEG أو PNG أو WebP، بحد أقصى 1 ميجابايت. سيحوّل المتصفح الصورة إلى WebP أو JPEG ويصغّرها إلى 512×512 كحد أقصى قبل الرفع.</p>
        <input
          ref={fileInputRef}
          id="player-avatar"
          name="avatar"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={uploadAvatar}
          disabled={uploadingAvatar || savingName}
        />
        {uploadingAvatar && <p role="status">جارٍ تجهيز الصورة ورفعها…</p>}
        {(hasAvatar || avatarSelected) && <p>توجد صورة شخصية مرتبطة بهذا الملف.</p>}
      </div>

      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
