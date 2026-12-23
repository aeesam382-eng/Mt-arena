"use client";

import { useRouter } from "next/navigation";
import {
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";

import type { Language } from "@/lib/i18n";
import { uiCopy, type UiCopyKey } from "@/lib/ui-copy";

import AvatarCropper from "./avatar-cropper";

type Props = {
  language: Language;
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
  language,
  communitySlug,
  initialInGameName,
  hasAvatar,
}: Props) {
  const t = (key: UiCopyKey) => uiCopy(language, key);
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
      setError(t("nameValidation"));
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
        throw new Error(result?.error || t("nameSaveError"));
      }

      setInGameName(normalizedName);
      router.refresh();
      setMessage(t("nameSaved"));
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : t("unexpected"),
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
      setError(t("imageTypes"));
      return;
    }

    if (
      file.size < 1 ||
      file.size > MAX_SOURCE_AVATAR_BYTES
    ) {
      setError(t("imageSize"));
      return;
    }

    setCropFile(file);
    setShowAvatarCropper(true);
  }

  async function uploadCroppedAvatar(blob: Blob) {
    setMessage("");
    setError("");

    if (blob.size < 1 || blob.size > MAX_AVATAR_BYTES) {
      setError(t("croppedSize"));
      return;
    }

    if (blob.type !== "image/jpeg") {
      setError(t("imageFormat"));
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
          result?.error || t("avatarUploadError"),
        );
      }

      setAvatarSelected(true);
      setShowAvatarCropper(false);
      setCropFile(null);

      router.refresh();
      setMessage(t("avatarUpdated"));
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : t("unexpected"),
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
      lang={language}
      dir={language === "ar" ? "rtl" : "ltr"}
      aria-labelledby="player-editor-title"
      className="player-profile-editor"
    >
      <h2 id="player-editor-title">{t("editPlayerProfile")}</h2>

      <form onSubmit={saveProfile}>
        <label htmlFor="player-in-game-name">
          {t("inGameName")}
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
          {savingName ? t("saving") : t("saveName")}
        </button>
      </form>

      <div>
        <label htmlFor="player-avatar">
          {t("avatar")}
        </label>

        <p>
          {t("avatarHelp")}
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
              language={language}
              initialFile={cropFile}
              onCropped={uploadCroppedAvatar}
              onCancel={cancelAvatarCrop}
            />
          </div>
        )}

        {uploadingAvatar && (
          <p role="status">
            {t("uploadingAvatar")}
          </p>
        )}

        {(hasAvatar || avatarSelected) && (
          <p>
            {t("avatarLinked")}
          </p>
        )}
      </div>

      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
