const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Origin-based CSRF protection for JSON Route Handlers.
 *
 * The required custom header forces browser cross-origin requests through CORS
 * preflight; the exact Origin comparison and Fetch Metadata check provide
 * independent same-origin enforcement. The header value is a protocol marker,
 * not a secret or a substitute for authentication.
 */
export function isValidCsrfRequest(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (!MUTATING_METHODS.has(method)) return false;

  const origin = request.headers.get("origin");
  if (!origin) return false;

  let requestOrigin: string;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    return false;
  }

  if (origin !== requestOrigin) return false;

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite.toLowerCase() !== "same-origin") return false;

  if (request.headers.get("x-mt-arena-csrf") !== "1") return false;

  const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/json") return false;

  return true;
}
