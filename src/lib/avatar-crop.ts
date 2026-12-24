export type AvatarCropRect = {
  x: number;
  y: number;
  size: number;
};

export type AvatarCropOptions = {
  outputSize?: number;
  mimeType?: "image/jpeg" | "image/webp";
  quality?: number;
};

const DEFAULT_OUTPUT_SIZE = 512;
const DEFAULT_MIME_TYPE = "image/jpeg";
const DEFAULT_QUALITY = 0.9;

function validateCrop(
  image: HTMLImageElement,
  crop: AvatarCropRect,
): void {
  if (
    !image.complete ||
    image.naturalWidth <= 0 ||
    image.naturalHeight <= 0
  ) {
    throw new Error("AVATAR_IMAGE_NOT_READY");
  }

  const values = [crop.x, crop.y, crop.size];

  if (!values.every(Number.isFinite)) {
    throw new Error("AVATAR_CROP_INVALID");
  }

  if (
    crop.x < 0 ||
    crop.y < 0 ||
    crop.size <= 0 ||
    crop.x + crop.size > image.naturalWidth ||
    crop.y + crop.size > image.naturalHeight
  ) {
    throw new Error("AVATAR_CROP_OUT_OF_BOUNDS");
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("AVATAR_CROP_EXPORT_FAILED"));
          return;
        }

        if (blob.type !== mimeType) {
          reject(new Error("AVATAR_CROP_FORMAT_UNSUPPORTED"));
          return;
        }

        if (blob.size === 0) {
          reject(new Error("AVATAR_CROP_EMPTY"));
          return;
        }

        resolve(blob);
      },
      mimeType,
      quality,
    );
  });
}

export async function cropAvatarImage(
  image: HTMLImageElement,
  crop: AvatarCropRect,
  options: AvatarCropOptions = {},
): Promise<Blob> {
  validateCrop(image, crop);

  const outputSize = options.outputSize ?? DEFAULT_OUTPUT_SIZE;
  const mimeType = options.mimeType ?? DEFAULT_MIME_TYPE;
  const quality = options.quality ?? DEFAULT_QUALITY;

  if (
    !Number.isSafeInteger(outputSize) ||
    outputSize <= 0 ||
    outputSize > 2048
  ) {
    throw new Error("AVATAR_OUTPUT_SIZE_INVALID");
  }

  if (
    mimeType !== "image/jpeg" &&
    mimeType !== "image/webp"
  ) {
    throw new Error("AVATAR_CROP_FORMAT_INVALID");
  }

  if (
    !Number.isFinite(quality) ||
    quality < 0 ||
    quality > 1
  ) {
    throw new Error("AVATAR_CROP_QUALITY_INVALID");
  }

  const canvas = document.createElement("canvas");

  canvas.width = outputSize;
  canvas.height = outputSize;

  try {
    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("AVATAR_CANVAS_UNAVAILABLE");
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";

    if (mimeType === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, outputSize, outputSize);
    }

    context.drawImage(
      image,
      crop.x,
      crop.y,
      crop.size,
      crop.size,
      0,
      0,
      outputSize,
      outputSize,
    );

    return await canvasToBlob(
      canvas,
      mimeType,
      quality,
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith("AVATAR_")
    ) {
      throw error;
    }

    throw new Error("AVATAR_CROP_FAILED");
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
