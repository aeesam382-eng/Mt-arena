import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { expect, test } from "@playwright/test";
import ts from "typescript";

type CropModule = {
  cropAvatarImage: (
    image: HTMLImageElement,
    crop: { x: number; y: number; size: number },
    options?: {
      outputSize?: number;
      mimeType?: "image/jpeg" | "image/webp";
      quality?: number;
    },
  ) => Promise<Blob>;
};

type CanvasCall = {
  drawImage?: unknown[];
  fillRect?: unknown[];
  mimeType?: string;
  quality?: number;
};

function createHarness(options: {
  contextAvailable?: boolean;
  blob?: Blob | null;
  drawError?: Error;
} = {}) {
  const calls: CanvasCall = {};
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => {
      if (options.contextAvailable === false) return null;

      return {
        imageSmoothingEnabled: false,
        imageSmoothingQuality: "low",
        fillStyle: "",
        fillRect: (...args: unknown[]) => {
          calls.fillRect = args;
        },
        drawImage: (...args: unknown[]) => {
          if (options.drawError) throw options.drawError;
          calls.drawImage = args;
        },
      };
    },
    toBlob: (
      callback: BlobCallback,
      mimeType: string,
      quality: number,
    ) => {
      calls.mimeType = mimeType;
      calls.quality = quality;

      const blob =
        options.blob === undefined
          ? new Blob(["avatar"], { type: mimeType })
          : options.blob;

      callback(blob);
    },
  };

  const source = readFileSync(
    resolve(process.cwd(), "src/lib/avatar-crop.ts"),
    "utf8",
  );

  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });

  const exportsObject: Record<string, unknown> = {};
  const moduleObject = { exports: exportsObject };

  runInNewContext(
    compiled.outputText,
    {
      exports: exportsObject,
      module: moduleObject,
      Blob,
      Error,
      Number,
      Promise,
      document: {
        createElement: (tag: string) => {
          if (tag !== "canvas") {
            throw new Error("Unexpected element: " + tag);
          }
          return canvas;
        },
      },
    },
  );

  return {
    crop: (moduleObject.exports as CropModule).cropAvatarImage,
    canvas,
    calls,
  };
}

function readyImage(): HTMLImageElement {
  return {
    complete: true,
    naturalWidth: 1200,
    naturalHeight: 900,
  } as HTMLImageElement;
}

const validCrop = {
  x: 100,
  y: 50,
  size: 600,
};

test("exports a working crop function with the default JPEG output", async () => {
  const harness = createHarness();
  const blob = await harness.crop(readyImage(), validCrop);

  expect(blob.type).toBe("image/jpeg");
  expect(blob.size).toBeGreaterThan(0);
  expect(harness.canvas.width).toBe(0);
  expect(harness.canvas.height).toBe(0);
  expect(harness.calls.mimeType).toBe("image/jpeg");
  expect(harness.calls.quality).toBe(0.9);
});

test("draws the selected square crop into the requested output dimensions", async () => {
  const harness = createHarness();

  await harness.crop(readyImage(), validCrop, {
    outputSize: 256,
  });

  expect(harness.calls.drawImage).toEqual([
    expect.anything(),
    100,
    50,
    600,
    600,
    0,
    0,
    256,
    256,
  ]);
  expect(harness.canvas.width).toBe(0);
  expect(harness.canvas.height).toBe(0);
});

test("uses a white background for JPEG output", async () => {
  const harness = createHarness();

  await harness.crop(readyImage(), validCrop);

  expect(harness.calls.fillRect).toEqual([0, 0, 512, 512]);
});

test("does not paint a JPEG background when exporting WebP", async () => {
  const harness = createHarness();

  const blob = await harness.crop(readyImage(), validCrop, {
    mimeType: "image/webp",
    quality: 0.8,
  });

  expect(blob.type).toBe("image/webp");
  expect(harness.calls.fillRect).toBeUndefined();
  expect(harness.calls.quality).toBe(0.8);
});

test("rejects an image that has not finished loading", async () => {
  const harness = createHarness();
  const image = {
    complete: false,
    naturalWidth: 1200,
    naturalHeight: 900,
  } as HTMLImageElement;

  await expect(
    harness.crop(image, validCrop),
  ).rejects.toThrow("AVATAR_IMAGE_NOT_READY");
});

test("rejects a crop rectangle outside the image bounds", async () => {
  const harness = createHarness();

  await expect(
    harness.crop(readyImage(), {
      x: 900,
      y: 50,
      size: 400,
    }),
  ).rejects.toThrow("AVATAR_CROP_OUT_OF_BOUNDS");
});

test("rejects non-finite crop coordinates", async () => {
  const harness = createHarness();

  await expect(
    harness.crop(readyImage(), {
      x: Number.NaN,
      y: 0,
      size: 100,
    }),
  ).rejects.toThrow("AVATAR_CROP_INVALID");
});

test("rejects invalid output dimensions, formats and quality values", async () => {
  const harness = createHarness();
  const image = readyImage();

  await expect(
    harness.crop(image, validCrop, { outputSize: 0 }),
  ).rejects.toThrow("AVATAR_OUTPUT_SIZE_INVALID");

  await expect(
    harness.crop(image, validCrop, {
      outputSize: 2049,
    }),
  ).rejects.toThrow("AVATAR_OUTPUT_SIZE_INVALID");

  await expect(
    harness.crop(image, validCrop, {
      mimeType: "image/png" as "image/jpeg",
    }),
  ).rejects.toThrow("AVATAR_CROP_FORMAT_INVALID");

  await expect(
    harness.crop(image, validCrop, { quality: 1.1 }),
  ).rejects.toThrow("AVATAR_CROP_QUALITY_INVALID");
});

test("rejects when the browser cannot provide a 2D canvas context", async () => {
  const harness = createHarness({ contextAvailable: false });

  await expect(
    harness.crop(readyImage(), validCrop),
  ).rejects.toThrow("AVATAR_CANVAS_UNAVAILABLE");
});

test("rejects when Canvas cannot export a Blob", async () => {
  const harness = createHarness({ blob: null });

  await expect(
    harness.crop(readyImage(), validCrop),
  ).rejects.toThrow("AVATAR_CROP_EXPORT_FAILED");
});

test("rejects an exported Blob with an unexpected MIME type", async () => {
  const harness = createHarness({
    blob: new Blob(["avatar"], { type: "image/png" }),
  });

  await expect(
    harness.crop(readyImage(), validCrop),
  ).rejects.toThrow("AVATAR_CROP_FORMAT_UNSUPPORTED");
});

test("rejects an empty exported Blob", async () => {
  const harness = createHarness({
    blob: new Blob([], { type: "image/jpeg" }),
  });

  await expect(
    harness.crop(readyImage(), validCrop),
  ).rejects.toThrow("AVATAR_CROP_EMPTY");
});

test("normalizes unexpected drawing failures and releases the canvas", async () => {
  const harness = createHarness({
    drawError: new Error("unexpected browser failure"),
  });

  await expect(
    harness.crop(readyImage(), validCrop),
  ).rejects.toThrow("AVATAR_CROP_FAILED");

  expect(harness.canvas.width).toBe(0);
  expect(harness.canvas.height).toBe(0);
});
