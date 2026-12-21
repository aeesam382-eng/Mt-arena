const BLOB_API_VERSION = "13";
const BLOB_API_URL = "https://vercel.com/api/blob/";

type PrivateImageContentType = "image/webp" | "image/jpeg";

type PrivateBlobConfig = {
  token: string;
  storeId: string;
  host: string;
};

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
    host: `${storeId}.private.blob.vercel-storage.com`,
  };
}

export function isOwnedPrivateBlobUrl(value: string): boolean {
  const config = getPrivateBlobConfig();
  if (!config) return false;

  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === config.host &&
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
}): Promise<string> {
  const config = getPrivateBlobConfig();
  if (!config) throw new Error("BLOB_NOT_CONFIGURED");

  if (
    !input.pathname ||
    input.pathname.startsWith("/") ||
    input.pathname.includes("..") ||
    input.pathname.includes("\\\\") ||
    input.pathname.includes("//")
  ) {
    throw new Error("BLOB_INVALID_PATHNAME");
  }

  const endpoint = new URL(BLOB_API_URL);
  endpoint.searchParams.set("pathname", input.pathname);

  const response = await fetch(endpoint, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${config.token}`,
      "x-api-version": BLOB_API_VERSION,
      "x-vercel-blob-store-id": config.storeId,
      "x-vercel-blob-access": "private",
      "x-content-type": input.contentType,
      "x-add-random-suffix": "0",
      "Content-Type": "application/octet-stream",
    },
    body: new Uint8Array(input.bytes),
    cache: "no-store",
  });

  if (!response.ok) throw new Error("BLOB_UPLOAD_FAILED");

  const result = (await response.json()) as { url?: unknown };
  if (
    typeof result.url !== "string" ||
    !isOwnedPrivateBlobUrl(result.url)
  ) {
    throw new Error("BLOB_UPLOAD_INVALID_RESPONSE");
  }

  return result.url;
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
