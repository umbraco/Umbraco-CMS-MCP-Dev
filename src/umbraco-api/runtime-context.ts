import { getActiveRequestContext, UMBRACO_VERSION_CONTEXT_KEY } from "@umbraco-cms/mcp-server-sdk";

/**
 * Holds the connected Umbraco server version, populated once at startup.
 *
 * Used by collection registrations to decide whether to expose tools that
 * depend on endpoints introduced in newer Umbraco releases (e.g. the
 * create-and-publish and sort-children endpoints added in 18.1). Once the
 * supported floor reaches the minor a gate checks, that gate can be deleted.
 */

let umbracoVersion: string | null = null;

/**
 * Controls whether the filePath upload source is exposed in media upload tools.
 * Defaults to false (safe for Cloudflare Workers / hosted environments where
 * the local filesystem is unavailable). Set to true in the Node/stdio entry
 * point where filesystem access is available.
 */
let allowFilePathUploads = false;

export function setAllowFilePathUploads(allow: boolean): void {
  allowFilePathUploads = allow;
}

export function isFilePathUploadAllowed(): boolean {
  return allowFilePathUploads;
}

/** Default ceiling on decoded base64 media uploads: 10 KiB. */
export const DEFAULT_BASE64_MAX_BYTES = 10 * 1024;

/**
 * Ceiling on decoded base64 uploads in create-media. Defaults to 10 KiB so a
 * model that types base64 out by hand can't truncate it or swap in a thumbnail
 * and save a corrupt file. Deployments whose callers send real bytes (e.g. a
 * page or app calling the tool directly) can raise it with
 * UMBRACO_BASE64_MAX_KB / --umbraco-base64-max-kb.
 */
let base64MaxBytes = DEFAULT_BASE64_MAX_BYTES;

export function getBase64MaxBytes(): number {
  return base64MaxBytes;
}

/**
 * Parses a UMBRACO_BASE64_MAX_KB value: a whole number of KiB above zero.
 * Accepts a string (env var, CLI flag, quoted wrangler var) or a number (an
 * unquoted wrangler `[vars]` entry reaches the Worker's env as a number).
 * Returns the limit in bytes, or undefined when the value is unset or invalid.
 */
export function parseBase64MaxKb(raw: unknown): number | undefined {
  if (typeof raw === "number") {
    return Number.isSafeInteger(raw) && raw > 0 ? raw * 1024 : undefined;
  }
  if (typeof raw !== "string" || raw.trim() === "") return undefined;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const kib = Number(trimmed);
  return Number.isSafeInteger(kib) && kib > 0 ? kib * 1024 : undefined;
}

/**
 * Applies a UMBRACO_BASE64_MAX_KB value from config. Unset keeps the 10 KiB
 * default; an invalid value also keeps the default and logs a warning, so a
 * typo never silently removes the limit.
 */
/** Last invalid value warned about, so the hosted Worker (which applies the
 *  setting on every session's init) warns once per value, not per session. */
let lastWarnedBase64MaxKb: string | undefined;

export function configureBase64MaxKb(raw: unknown): void {
  if (raw === undefined || (typeof raw === "string" && raw.trim() === "")) {
    base64MaxBytes = DEFAULT_BASE64_MAX_BYTES;
    return;
  }
  const bytes = parseBase64MaxKb(raw);
  if (bytes === undefined) {
    const shown = JSON.stringify(raw) ?? String(raw);
    if (shown !== lastWarnedBase64MaxKb) {
      lastWarnedBase64MaxKb = shown;
      console.warn(
        `Ignoring UMBRACO_BASE64_MAX_KB=${shown}: expected a whole number of KiB above zero. ` +
        `Using the default of ${DEFAULT_BASE64_MAX_BYTES / 1024} KiB.`
      );
    }
    base64MaxBytes = DEFAULT_BASE64_MAX_BYTES;
    return;
  }
  base64MaxBytes = bytes;
}

export function setUmbracoVersion(version: string | null | undefined): void {
  umbracoVersion = version ?? null;
}

export function getUmbracoVersion(): string | null {
  return umbracoVersion;
}

/**
 * Returns true if the connected Umbraco is at least the requested major.minor.
 * Conservative: returns false when the version is unknown so legacy tools win
 * for any environment where the version probe failed.
 */
export function isUmbracoAtLeast(major: number, minor: number, requestVersion?: string): boolean {
  // Version precedence:
  //   1. the version passed in (registration time: `tools(user, { umbracoVersion })`),
  //   2. the version on the active request context (handler time, hosted),
  //   3. the start-up version set by the stdio entry point.
  // Hosted never sets (3) — one isolate serves many sites — so only the
  // per-request value counts there. Unknown version: legacy branch.
  const version = requestVersion ?? getActiveRequestContext()?.[UMBRACO_VERSION_CONTEXT_KEY] ?? umbracoVersion;
  if (!version) return false;
  const [maj, min] = version.split(".").map((n) => parseInt(n, 10));
  if (Number.isNaN(maj) || Number.isNaN(min)) return false;
  if (maj > major) return true;
  if (maj < major) return false;
  return min >= minor;
}
