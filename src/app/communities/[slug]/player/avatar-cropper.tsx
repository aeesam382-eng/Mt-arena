"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  cropAvatarImage,
  type AvatarCropRect,
} from "@/lib/avatar-crop";
import type { Language } from "@/lib/i18n";
import { uiCopy, type UiCopyKey } from "@/lib/ui-copy";

type AvatarCropperProps = {
  language: Language;
  onCropped: (blob: Blob) => void | Promise<void>;
  onCancel?: () => void;
  initialFile?: File | null;
};

const VIEWPORT_SIZE = 280;
const OUTPUT_SIZE = 512;
const MAX_ZOOM = 3;
const MIN_FILE_SIZE = 1;
const MAX_FILE_SIZE = 10 * 1024 * 1024;

type ImageDimensions = {
  width: number;
  height: number;
};

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
};

function clamp(
  value: number,
  min: number,
  max: number,
): number {
  return Math.min(Math.max(value, min), max);
}

function getBaseScale(
  dimensions: ImageDimensions,
): number {
  return Math.max(
    VIEWPORT_SIZE / dimensions.width,
    VIEWPORT_SIZE / dimensions.height,
  );
}

function getCropPosition(
  x: number,
  y: number,
  dimensions: ImageDimensions,
  scale: number,
): AvatarCropRect {
  return {
    x: -x / scale,
    y: -y / scale,
    size: VIEWPORT_SIZE / scale,
  };
}

function getImagePosition(
  x: number,
  y: number,
  dimensions: ImageDimensions,
  scale: number,
) {
  const width = dimensions.width * scale;
  const height = dimensions.height * scale;

  return {
    x: clamp(x, VIEWPORT_SIZE - width, 0),
    y: clamp(y, VIEWPORT_SIZE - height, 0),
  };
}

export default function AvatarCropper({
  language,
  onCropped,
  onCancel,
  initialFile = null,
}: AvatarCropperProps) {
  const t = (key: UiCopyKey) => uiCopy(language, key);
  const imageRef = useRef<HTMLImageElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [file, setFile] = useState<File | null>(initialFile);
  const [imageUrl, setImageUrl] = useState("");
  const [dimensions, setDimensions] =
    useState<ImageDimensions | null>(null);

  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({
    x: 0,
    y: 0,
  });

  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setImageUrl("");
      setDimensions(null);
      return;
    }

    const url = URL.createObjectURL(file);

    objectUrlRef.current = url;
    setImageUrl(url);
    setDimensions(null);
    setZoom(1);
    setPosition({ x: 0, y: 0 });
    setError(null);

    return () => {
      URL.revokeObjectURL(url);

      if (objectUrlRef.current === url) {
        objectUrlRef.current = null;
      }
    };
  }, [file]);

  const handleFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFile = event.target.files?.[0];

      event.target.value = "";

      if (!selectedFile) return;

      if (!["image/jpeg", "image/png", "image/webp"].includes(selectedFile.type)) {
        setError(t("avatarInvalidFile"));
        return;
      }

      if (
        selectedFile.size < MIN_FILE_SIZE ||
        selectedFile.size > MAX_FILE_SIZE
      ) {
        setError(t("avatarSourceTooLarge"));
        return;
      }

      setError(null);
      setFile(selectedFile);
    },
    [language],
  );

  const handleImageLoad = useCallback(() => {
    const image = imageRef.current;

    if (!image) return;

    const width = image.naturalWidth;
    const height = image.naturalHeight;

    if (width <= 0 || height <= 0) {
      setError(t("avatarDimensionsError"));
      return;
    }

    const nextDimensions = { width, height };
    const scale = getBaseScale(nextDimensions);

    setDimensions(nextDimensions);
    setZoom(1);

    setPosition({
      x: (VIEWPORT_SIZE - width * scale) / 2,
      y: (VIEWPORT_SIZE - height * scale) / 2,
    });

    setError(null);
  }, [language]);

  const getCurrentScale = useCallback(() => {
    if (!dimensions) return 0;

    return getBaseScale(dimensions) * zoom;
  }, [dimensions, zoom]);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!dimensions || isProcessing) return;

      event.preventDefault();

      dragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: position.x,
        originY: position.y,
      };

      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [dimensions, isProcessing, position],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;

      if (
        !drag ||
        drag.pointerId !== event.pointerId ||
        !dimensions
      ) {
        return;
      }

      event.preventDefault();

      const scale = getCurrentScale();

      const next = getImagePosition(
        drag.originX + event.clientX - drag.startX,
        drag.originY + event.clientY - drag.startY,
        dimensions,
        scale,
      );

      setPosition(next);
    },
    [dimensions, getCurrentScale],
  );

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (dragRef.current?.pointerId !== event.pointerId) {
        return;
      }

      dragRef.current = null;

      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    },
    [],
  );

  const handleZoomChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      if (!dimensions) return;

      const nextZoom = clamp(
        Number(event.target.value),
        1,
        MAX_ZOOM,
      );

      const oldScale = getCurrentScale();
      const newScale = getBaseScale(dimensions) * nextZoom;

      const centerX = VIEWPORT_SIZE / 2;
      const centerY = VIEWPORT_SIZE / 2;

      const next = getImagePosition(
        centerX - (centerX - position.x) * (newScale / oldScale),
        centerY - (centerY - position.y) * (newScale / oldScale),
        dimensions,
        newScale,
      );

      setZoom(nextZoom);
      setPosition(next);
    },
    [dimensions, getCurrentScale, position],
  );

  const handleReset = useCallback(() => {
    if (!dimensions) return;

    const scale = getBaseScale(dimensions);

    setZoom(1);
    setPosition({
      x: (VIEWPORT_SIZE - dimensions.width * scale) / 2,
      y: (VIEWPORT_SIZE - dimensions.height * scale) / 2,
    });

    setError(null);
  }, [dimensions]);

  const handleCrop = useCallback(async () => {
    const image = imageRef.current;

    if (!image || !dimensions || !file || isProcessing) {
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const scale = getCurrentScale();

      const crop = getCropPosition(
        position.x,
        position.y,
        dimensions,
        scale,
      );

      const blob = await cropAvatarImage(
        image,
        crop,
        {
          outputSize: OUTPUT_SIZE,
          mimeType: "image/jpeg",
          quality: 0.9,
        },
      );

      await onCropped(blob);
    } catch (err) {
      console.error("Avatar crop failed:", err);

      setError(
        t("avatarCropFailed"),
      );
    } finally {
      setIsProcessing(false);
    }
  }, [
    dimensions,
    file,
    getCurrentScale,
    isProcessing,
    onCropped,
    position,
    language,
  ]);

  return (
    <section
      lang={language}
      dir={language === "ar" ? "rtl" : "ltr"}
      className="w-full max-w-md mx-auto rounded-2xl border border-white/10 bg-[#111111] p-5 text-white"
      aria-label={t("avatarCropTitle")}
    >
      <div className="mb-5 text-center">
        <h2 className="text-xl font-bold">
          {t("avatarCropTitle")}
        </h2>

        <p className="mt-2 text-sm text-gray-400">
          {t("avatarCropDescription")}
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
        aria-label={t("avatarChoose")}
      />

      {!file && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex min-h-48 w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-yellow-500/40 bg-white/5 transition hover:bg-white/10"
        >
          <span className="text-4xl" aria-hidden="true">
            +
          </span>

          <span className="font-semibold">
            {t("avatarChooseProfile")}
          </span>

          <span className="text-xs text-gray-400">
            {t("avatarFormatsLimit")}
          </span>
        </button>
      )}

      {file && imageUrl && (
        <>
          <div className="flex justify-center">
            <div
              className="relative overflow-hidden rounded-full border-2 border-yellow-500 bg-black shadow-lg"
              style={{
                width: VIEWPORT_SIZE,
                height: VIEWPORT_SIZE,
                touchAction: "none",
                cursor: isProcessing ? "wait" : "grab",
              }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              role="group"
              aria-label={t("avatarMoveArea")}
            >
              <img
                ref={imageRef}
                src={imageUrl}
                alt={t("avatarPreviewAlt")}
                draggable={false}
                onLoad={handleImageLoad}
                onError={() => {
                  setError(t("avatarDimensionsError"));
                  setDimensions(null);
                }}
                className="pointer-events-none absolute max-w-none select-none"
                style={
                  dimensions
                    ? {
                        width: dimensions.width * getCurrentScale(),
                        height: dimensions.height * getCurrentScale(),
                        left: position.x,
                        top: position.y,
                      }
                    : {
                        visibility: "hidden",
                      }
                }
              />

              {!dimensions && (
                <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-400">
                  {t("avatarLoading")}
                </div>
              )}
            </div>
          </div>

          <p className="mt-3 text-center text-xs text-gray-400">
            {t("avatarDragHelp")}
          </p>

          <div className="mt-6">
            <div className="mb-3 flex items-center justify-between">
              <label
                htmlFor="avatar-zoom"
                className="text-sm font-medium"
              >
                {t("avatarZoom")}
              </label>

              <span className="text-sm text-yellow-400">
                {Math.round(zoom * 100)}%
              </span>
            </div>

            <input
              id="avatar-zoom"
              type="range"
              min="1"
              max={MAX_ZOOM}
              step="0.05"
              value={zoom}
              onChange={handleZoomChange}
              disabled={!dimensions || isProcessing}
              className="w-full cursor-pointer accent-yellow-500"
              aria-label={t("avatarZoomControl")}
            />

            <div className="mt-1 flex justify-between text-xs text-gray-500">
              <span>1x</span>
              <span>3x</span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleReset}
              disabled={!dimensions || isProcessing}
              className="flex-1 rounded-xl border border-white/15 px-4 py-3 text-sm transition hover:bg-white/10 disabled:opacity-40"
            >
              {t("avatarReset")}
            </button>

            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={isProcessing}
              className="flex-1 rounded-xl border border-white/15 px-4 py-3 text-sm transition hover:bg-white/10 disabled:opacity-40"
            >
              {t("avatarChange")}
            </button>
          </div>

          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={onCancel}
              disabled={isProcessing}
              className="flex-1 rounded-xl bg-white/10 px-4 py-3 font-semibold transition hover:bg-white/15 disabled:opacity-40"
            >
              {t("cancel")}
            </button>

            <button
              type="button"
              onClick={handleCrop}
              disabled={!dimensions || isProcessing}
              className="flex-1 rounded-xl bg-yellow-500 px-4 py-3 font-bold text-black transition hover:bg-yellow-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isProcessing
                ? t("avatarProcessing")
                : t("avatarApply")}
            </button>
          </div>
        </>
      )}

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-center text-sm text-red-400"
        >
          {error}
        </p>
      )}

      <p className="mt-5 text-center text-xs text-gray-500">
        {t("avatarFinalSize")}
      </p>
    </section>
  );
}
