import { randomUUID } from "node:crypto";

const BLOB_API_VERSION = "13";
const BLOB_API_URL = "https://vercel.com/api/blob/";
const DEFAULT_UPLOAD_TIMEOUT_MS = 10_000;
const MAX_UPLOAD_TIMEOUT_MS = 30_000;

type PrivateImageContentType = "image/webp" | "image/jpeg";

type PrivateBlobConfig = {
  token: string;
  storeId: string;
  host: string;
};

export class PrivateBlobUploadError extends Error {
  readonly diagnosticCode: string;
  readonly httpStatus: number | null;
  readonly requestId: string;
  readonly attempt: number;

  constructor(input: {
    diagnosticCode: string;
    httpStatus: number | null;
    requestId: string;
    attempt: number;
  }) {
    super(input.diagnosticCode);
    this.name = "PrivateBlobUploadError";
    this.diagnosticCode = input.diagnosticCode;
    this.httpStatus = input.httpStatus;
    this.requestId = input.requestId;
    this.attempt = input.attempt;
  }
}

function getUploadTimeoutMs(): number {
  const configured = Number(process.env.BLOB_UPLOAD_TIMEOUT_MS);

  if (!Number.isFinite(configured) || configured <= 0) {
    return DEFAULT_UPLOAD_TIMEOUT_MS;
  }

  return Math.min(
    Math.max(Math.floor(configured), 1_000),
    MAX_UPLOAD_TIMEOUT_MS,
  );
}

function normalizeStoreId(value: string) {
  return value.startsWith("store_") ? value.slice("store_".length) : value;
}

// Mirrors the official SDK's read-write-token parsing convention:
// token.split("_")[3] is the store id in vercel_blob_rw_<storeId>_...
function parseStoreIdFromReadWriteToken(token: string) {
  const [, , , storeId = ""] = token.split("_");
  return storeId;
}

function getPrivateBlobConfig(): PrivateBlobConfig | null {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) return null;

  const configuredStoreId = process.env.BLOB_STORE_ID?.trim();
  const storeId = normalizeStoreId(
    configuredStoreId || parseStoreIdFromReadWriteToken(token),
  );

  if (!storeId || !/^[a-z0-9]+$/i.test(storeId)) return null;

  return {
    token,
    storeId,
    host: `store_${storeId}.private.blob.vercel-storage.com`,
  };
}

function getBlobHostDiagnostic(value: string) {
  try {
    const hostname = new URL(value).hostname;
    const parts = hostname.split(".");

    return {
      hostPartCount: parts.length,
      firstPartLength: parts[0]?.length ?? 0,
      hasStorePrefix: parts[0]?.startsWith("store_") ?? false,
      hostSuffix:
        parts.slice(-4).join(".") === "private.blob.vercel-storage.com"
          ? "private.blob.vercel-storage.com"
          : "other",
    } as const;
  } catch {
    return {
      hostPartCount: null,
      firstPartLength: null,
      hasStorePrefix: null,
      hostSuffix: null,
    } as const;
  }
}

export function isOwnedPrivateBlobUrl(value: string): boolean {
  const config = getPrivateBlobConfig();
  if (!config) return false;

  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (url.hostname === config.host ||
        url.hostname === `${config.storeId}.private.blob.vercel-storage.com`) &&
      url.port === "" &&
      url.username === "" &&
      url.password === "" &&
      url.search === "" &&
      url.hash === ""
    );
  } catch {
    return false;
  }
}

export async function uploadPrivateBlob(input: {
  bytes: Uint8Array;
  contentType: PrivateImageContentType;
  pathname: string;
  requestId?: string;
}): Promise<string> {
  const requestId = input.requestId?.trim() || randomUUID();

  const config = getPrivateBlobConfig();
  if (!config) {
    throw new PrivateBlobUploadError({
      diagnosticCode: "BLOB_NOT_CONFIGURED",
      httpStatus: null,
      requestId,
      attempt: 0,
    });
  }

  if (
    !input.pathname ||
    input.pathname.startsWith("/") ||
    input.pathname.includes("..") ||
    input.pathname.includes("\\\\") ||
    input.pathname.includes("//")
  ) {
    throw new PrivateBlobUploadError({
      diagnosticCode: "BLOB_INVALID_PATHNAME",
      httpStatus: null,
      requestId,
      attempt: 0,
    });
  }

  const endpoint = new URL(BLOB_API_URL);
  endpoint.searchParams.set("pathname", input.pathname);

  const timeoutMs = getUploadTimeoutMs();

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const controller = new AbortController();
    let timedOut = false;

    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    let response: Response;

    try {
      response = await fetch(endpoint, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${config.token}`,
          "x-api-version": BLOB_API_VERSION,
          "x-vercel-blob-store-id": config.storeId,
          "x-vercel-blob-access": "private",
          "x-content-type": input.contentType,
          "x-add-random-suffix": "0",
          "x-api-blob-request-id": requestId,
          "x-api-blob-request-attempt": String(attempt),
          "Content-Type": "application/octet-stream",
        },
        body: new Uint8Array(input.bytes),
        cache: "no-store",
        signal: controller.signal,
      });
    } catch {
      clearTimeout(timeout);

      const diagnosticCode = timedOut
        ? "BLOB_UPLOAD_TIMEOUT"
        : "BLOB_UPLOAD_NETWORK_FAILED";

      if (attempt < 2) continue;

      throw new PrivateBlobUploadError({
        diagnosticCode,
        httpStatus: null,
        requestId,
        attempt,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      const retryable = response.status === 429 || response.status >= 500;

      if (retryable && attempt < 2) continue;

      throw new PrivateBlobUploadError({
        diagnosticCode: "BLOB_UPLOAD_FAILED",
        httpStatus: response.status,
        requestId,
        attempt,
      });
    }

    let result: { url?: unknown };

    try {
      result = (await response.json()) as { url?: unknown };
    } catch {
      throw new PrivateBlobUploadError({
        diagnosticCode: "BLOB_UPLOAD_INVALID_RESPONSE",
        httpStatus: response.status,
        requestId,
        attempt,
      });
    }

    if (typeof result.url !== "string") {
      throw new PrivateBlobUploadError({
        diagnosticCode: "BLOB_UPLOAD_INVALID_RESPONSE",
        httpStatus: response.status,
        requestId,
        attempt,
      });
    }

    if (!isOwnedPrivateBlobUrl(result.url)) {
      console.warn({
        stage: "blob_host_diagnostic",
        diagnosticCode: "BLOB_HOST_MISMATCH_DIAGNOSTIC",
        ...getBlobHostDiagnostic(result.url),
      });

      throw new PrivateBlobUploadError({
        diagnosticCode: "BLOB_UPLOAD_INVALID_RESPONSE",
        httpStatus: response.status,
        requestId,
        attempt,
      });
    }

    return result.url;
  }

  throw new PrivateBlobUploadError({
    diagnosticCode: "BLOB_UPLOAD_FAILED",
    httpStatus: null,
    requestId,
    attempt: 2,
  });
}

export async function readPrivateBlob(url: string): Promise<Response> {
  const config = getPrivateBlobConfig();
  if (!config || !isOwnedPrivateBlobUrl(url)) {
    throw new Error("BLOB_INVALID_PRIVATE_URL");
  }

  return fetch(url, {
    headers: {
      Authorization: `Bearer ${config.token}`,
      "x-api-version": BLOB_API_VERSION,
      "x-vercel-blob-store-id": config.storeId,
    },
    cache: "no-store",
    redirect: "error",
  });
}

export async function deletePrivateBlob(url: string): Promise<void> {
  const config = getPrivateBlobConfig();
  if (!config || !isOwnedPrivateBlobUrl(url)) return;

  const response = await fetch("https://vercel.com/api/blob/delete", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.token}`,
      "x-api-version": BLOB_API_VERSION,
      "x-vercel-blob-store-id": config.storeId,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ urls: [url] }),
    cache: "no-store",
  });

  if (!response.ok) throw new Error("BLOB_DELETE_FAILED");
}
