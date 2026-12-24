import { randomUUID } from "node:crypto";

const BLOB_API_VERSION = "13";
const BLOB_API_URL = "https://vercel.com/api/blob/";
const BLOB_DELETE_API_URL = "https://vercel.com/api/blob/delete";
const PRIVATE_BLOB_DOMAIN = ".private.blob.vercel-storage.com";
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_REQUEST_ATTEMPTS = 2;

type PrivateImageContentType = "image/webp" | "image/jpeg";

type PrivateBlobConfig = {
  token: string;
  storeId: string;
};

type RequestBuildInput = {
  attempt: number;
};

type RequestWithRetryInput = {
  url: string | URL;
  requestId: string;
  buildRequestInit: (
    input: RequestBuildInput,
  ) => RequestInit;
};

type RequestWithRetryResult = {
  response: Response;
  attempt: number;
};

class PrivateBlobRequestError extends Error {
  readonly diagnosticCode: string;
  readonly httpStatus: number | null;
  readonly attempt: number;

  constructor(input: {
    diagnosticCode: string;
    httpStatus: number | null;
    attempt: number;
  }) {
    super(input.diagnosticCode);
    this.name = "PrivateBlobRequestError";
    this.diagnosticCode = input.diagnosticCode;
    this.httpStatus = input.httpStatus;
    this.attempt = input.attempt;
  }
}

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

function normalizeStoreId(value: string): string {
  return value.startsWith("store_")
    ? value.slice("store_".length)
    : value;
}

// Mirrors the official SDK's read-write-token parsing convention:
// token.split("_")[3] is the store id in vercel_blob_rw_<storeId>_...
function parseStoreIdFromReadWriteToken(token: string): string {
  const [, , , storeId = ""] = token.split("_");
  return storeId;
}

function getPrivateBlobConfig(): PrivateBlobConfig | null {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();

  if (!token) {
    return null;
  }

  const configuredStoreId = process.env.BLOB_STORE_ID?.trim();

  const storeId = normalizeStoreId(
    configuredStoreId || parseStoreIdFromReadWriteToken(token),
  );

  if (!storeId || !/^[a-z0-9]+$/i.test(storeId)) {
    return null;
  }

  return {
    token,
    storeId,
  };
}

function isSafeBlobPathname(pathname: string): boolean {
  if (
    !pathname ||
    pathname.startsWith("/") ||
    pathname.includes("\\") ||
    pathname.includes("//") ||
    !/^[A-Za-z0-9._/-]+$/.test(pathname)
  ) {
    return false;
  }

  const segments = pathname.split("/");

  return segments.every(
    (segment) =>
      segment.length > 0 &&
      segment !== "." &&
      segment !== "..",
  );
}

export function isOwnedPrivateBlobUrl(
  value: string,
  expectedPathname?: string,
): boolean {
  const config = getPrivateBlobConfig();

  if (!config) {
    return false;
  }

  try {
    const url = new URL(value);

    const expectedHostname =
      `${config.storeId}${PRIVATE_BLOB_DOMAIN}`.toLowerCase();

    return (
      url.protocol === "https:" &&
      url.hostname.toLowerCase() === expectedHostname &&
      url.port === "" &&
      url.username === "" &&
      url.password === "" &&
      url.search === "" &&
      url.hash === "" &&
      (expectedPathname === undefined ||
        url.pathname === expectedPathname)
    );
  } catch {
    return false;
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

async function cancelResponseBody(
  response: Response,
): Promise<void> {
  if (response.bodyUsed) {
    return;
  }

  try {
    await response.body?.cancel();
  } catch {
    // Body cancellation is best-effort; response content is never inspected.
  }
}

async function requestWithRetry(
  input: RequestWithRetryInput,
): Promise<RequestWithRetryResult> {
  for (
    let attempt = 1;
    attempt <= MAX_REQUEST_ATTEMPTS;
    attempt += 1
  ) {
    const controller = new AbortController();
    let timedOut = false;

    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    let response: Response;

    try {
      response = await fetch(input.url, {
        ...input.buildRequestInit({ attempt }),
        signal: controller.signal,
        cache: "no-store",
        redirect: "error",
      });
    } catch (error) {
      const diagnosticCode = timedOut
        ? "BLOB_REQUEST_TIMEOUT"
        : error instanceof TypeError
          ? "BLOB_REQUEST_NETWORK_FAILED"
          : "BLOB_REQUEST_FAILED";

      if (
        error instanceof TypeError &&
        !timedOut &&
        attempt < MAX_REQUEST_ATTEMPTS
      ) {
        continue;
      }

      throw new PrivateBlobRequestError({
        diagnosticCode,
        httpStatus: null,
        attempt,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (response.ok) {
      return {
        response,
        attempt,
      };
    }

    const retryable = isRetryableStatus(response.status);

    await cancelResponseBody(response);

    if (retryable && attempt < MAX_REQUEST_ATTEMPTS) {
      continue;
    }

    throw new PrivateBlobRequestError({
      diagnosticCode: "BLOB_REQUEST_FAILED",
      httpStatus: response.status,
      attempt,
    });
  }

  throw new PrivateBlobRequestError({
    diagnosticCode: "BLOB_REQUEST_FAILED",
    httpStatus: null,
    attempt: MAX_REQUEST_ATTEMPTS,
  });
}

function buildBlobRequestHeaders(input: {
  config: PrivateBlobConfig;
  requestId: string;
  attempt: number;
  contentType?: string;
}): HeadersInit {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${input.config.token}`,
    "x-api-version": BLOB_API_VERSION,
    "x-vercel-blob-store-id": input.config.storeId,
    "x-vercel-blob-access": "private",
    "x-api-blob-request-id": input.requestId,
    "x-api-blob-request-attempt": String(input.attempt),
  };

  if (input.contentType) {
    headers["Content-Type"] = input.contentType;
  }

  return headers;
}

function toUploadError(
  error: unknown,
  requestId: string,
): PrivateBlobUploadError {
  if (error instanceof PrivateBlobRequestError) {
    return new PrivateBlobUploadError({
      diagnosticCode:
        error.diagnosticCode === "BLOB_REQUEST_TIMEOUT"
          ? "BLOB_UPLOAD_TIMEOUT"
          : error.diagnosticCode === "BLOB_REQUEST_NETWORK_FAILED"
            ? "BLOB_UPLOAD_NETWORK_FAILED"
            : "BLOB_UPLOAD_FAILED",
      httpStatus: error.httpStatus,
      requestId,
      attempt: error.attempt,
    });
  }

  return new PrivateBlobUploadError({
    diagnosticCode: "BLOB_UPLOAD_FAILED",
    httpStatus: null,
    requestId,
    attempt: 0,
  });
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

  if (!isSafeBlobPathname(input.pathname)) {
    throw new PrivateBlobUploadError({
      diagnosticCode: "BLOB_INVALID_PATHNAME",
      httpStatus: null,
      requestId,
      attempt: 0,
    });
  }

  const endpoint = new URL(BLOB_API_URL);
  endpoint.searchParams.set("pathname", input.pathname);

  let response: Response;
  let attempt: number;

  try {
    const result = await requestWithRetry({
      url: endpoint,
      requestId,
      buildRequestInit: ({ attempt }) => ({
        method: "PUT",
        headers: {
          ...buildBlobRequestHeaders({
            config,
            requestId,
            attempt,
          }),
          "x-content-type": input.contentType,
          "x-add-random-suffix": "0",
          "Content-Type": "application/octet-stream",
        },
        body: new Uint8Array(input.bytes),
      }),
    });

    response = result.response;
    attempt = result.attempt;
  } catch (error) {
    throw toUploadError(error, requestId);
  }

  let result: { url?: unknown };

  try {
    result = (await response.json()) as { url?: unknown };
  } catch {
    await cancelResponseBody(response);

    throw new PrivateBlobUploadError({
      diagnosticCode: "BLOB_UPLOAD_INVALID_RESPONSE",
      httpStatus: response.status,
      requestId,
      attempt,
    });
  }

  if (typeof result.url !== "string") {
    await cancelResponseBody(response);

    throw new PrivateBlobUploadError({
      diagnosticCode: "BLOB_UPLOAD_INVALID_RESPONSE",
      httpStatus: response.status,
      requestId,
      attempt,
    });
  }

  if (
    !isOwnedPrivateBlobUrl(
      result.url,
      `/${input.pathname}`,
    )
  ) {
    throw new PrivateBlobUploadError({
      diagnosticCode: "BLOB_UPLOAD_INVALID_RESPONSE",
      httpStatus: response.status,
      requestId,
      attempt,
    });
  }

  return result.url;
}

export async function readPrivateBlob(url: string): Promise<Response> {
  const config = getPrivateBlobConfig();

  if (!config || !isOwnedPrivateBlobUrl(url)) {
    throw new Error("BLOB_INVALID_PRIVATE_URL");
  }

  const requestId = randomUUID();

  try {
    const result = await requestWithRetry({
      url,
      requestId,
      buildRequestInit: ({ attempt }) => ({
        method: "GET",
        headers: buildBlobRequestHeaders({
          config,
          requestId,
          attempt,
        }),
      }),
    });

    return result.response;
  } catch {
    throw new Error("BLOB_READ_FAILED");
  }
}

export async function deletePrivateBlob(url: string): Promise<void> {
  const config = getPrivateBlobConfig();

  if (!config || !isOwnedPrivateBlobUrl(url)) {
    return;
  }

  const requestId = randomUUID();

  let response: Response;

  try {
    const result = await requestWithRetry({
      url: BLOB_DELETE_API_URL,
      requestId,
      buildRequestInit: ({ attempt }) => ({
        method: "POST",
        headers: {
          ...buildBlobRequestHeaders({
            config,
            requestId,
            attempt,
            contentType: "application/json",
          }),
        },
        body: JSON.stringify({ urls: [url] }),
      }),
    });

    response = result.response;
  } catch {
    throw new Error("BLOB_DELETE_FAILED");
  }

  await cancelResponseBody(response);
}
