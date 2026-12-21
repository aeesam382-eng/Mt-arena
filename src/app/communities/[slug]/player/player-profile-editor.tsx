"use client";

import { useRouter } from "next/navigation";
import {
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";

import AvatarCropper from "./avatar-cropper";

type Props = {
  communitySlug: string;
  initialInGameName: string;
  hasAvatar: boolean;
};

const MAX_SOURCE_AVATAR_BYTES = 10 * 1024 * 1024;
const MAX_AVATAR_BYTES = 1024 * 1024;

const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export default function PlayerProfileEditor({
  communitySlug,
  initialInGameName,
  hasAvatar,
}: Props) {
  const router = useRouter();

  const [inGameName, setInGameName] = useState(initialInGameName);
  const [avatarSelected, setAvatarSelected] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [showAvatarCropper, setShowAvatarCropper] = useState(false);

  const [savingName, setSavingName] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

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
      setError(
        caught instanceof Error
          ? caught.message
          : "حدث خطأ غير متوقع.",
      );
    } finally {
      setSavingName(false);
    }
  }

  function handleAvatarSelection(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    // Allow selecting the same file again after cancelling.
    event.target.value = "";

    if (!file) return;

    setMessage("");
    setError("");

    if (
      !ACCEPTED_IMAGE_TYPES.includes(
        file.type as (typeof ACCEPTED_IMAGE_TYPES)[number],
      )
    ) {
      setError("الصيغ المدعومة هي JPEG وPNG وWebP فقط.");
      return;
    }

    if (
      file.size < 1 ||
      file.size > MAX_SOURCE_AVATAR_BYTES
    ) {
      setError("يجب ألا يتجاوز حجم الصورة الأصلية 10 ميجابايت.");
      return;
    }

    setCropFile(file);
    setShowAvatarCropper(true);
  }

  async function uploadCroppedAvatar(blob: Blob) {
    setMessage("");
    setError("");

    if (blob.size < 1 || blob.size > MAX_AVATAR_BYTES) {
      setError("يجب ألا يتجاوز حجم الصورة بعد القص 1 ميجابايت.");
      return;
    }

    if (blob.type !== "image/jpeg") {
      setError("صيغة الصورة الناتجة غير مدعومة. يرجى إعادة القص.");
      return;
    }

    setUploadingAvatar(true);

    try {
      const prepared = new File(
        [blob],
        "player-avatar.jpg",
        {
          type: "image/jpeg",
          lastModified: Date.now(),
        },
      );

      const body = new FormData();
      body.append("avatar", prepared);

      const response = await fetch(`${basePath}/avatar`, {
        method: "POST",
        body,
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error || "تعذر رفع الصورة الشخصية.",
        );
      }

      setAvatarSelected(true);
      setShowAvatarCropper(false);
      setCropFile(null);

      router.refresh();
      setMessage("تم تحديث الصورة الشخصية.");
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "حدث خطأ غير متوقع.",
      );
    } finally {
      setUploadingAvatar(false);
    }
  }

  function cancelAvatarCrop() {
    if (uploadingAvatar) return;

    setShowAvatarCropper(false);
    setCropFile(null);
    setError("");
  }

  return (
    <section
      aria-labelledby="player-editor-title"
      className="player-profile-editor"
    >
      <h2 id="player-editor-title">تعديل ملف اللاعب</h2>

      <form onSubmit={saveProfile}>
        <label htmlFor="player-in-game-name">
          اسم اللاعب داخل اللعبة
        </label>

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

        <button
          type="submit"
          disabled={savingName || uploadingAvatar}
        >
          {savingName ? "جارٍ الحفظ…" : "حفظ الاسم"}
        </button>
      </form>

      <div>
        <label htmlFor="player-avatar">
          الصورة الشخصية
        </label>

        <p>
          اختر صورة بصيغة JPEG أو PNG أو WebP، ثم حرّكها
          وكبّرها داخل الإطار الدائري قبل اعتمادها.
          الحد الأقصى لحجم الصورة الأصلية 10 ميجابايت،
          والصورة النهائية 512×512 بكسل وبحجم لا يتجاوز
          1 ميجابايت.
        </p>

        <input
          id="player-avatar"
          name="avatar"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleAvatarSelection}
          disabled={uploadingAvatar || savingName}
        />

        {showAvatarCropper && cropFile && (
          <div className="mt-4">
            <AvatarCropper
              initialFile={cropFile}
              onCropped={uploadCroppedAvatar}
              onCancel={cancelAvatarCrop}
            />
          </div>
        )}

        {uploadingAvatar && (
          <p role="status">
            جارٍ رفع الصورة الشخصية…
          </p>
        )}

        {(hasAvatar || avatarSelected) && (
          <p>
            توجد صورة شخصية مرتبطة بهذا الملف.
          </p>
        )}
      </div>

      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
