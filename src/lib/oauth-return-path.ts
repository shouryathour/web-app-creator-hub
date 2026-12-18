/** Accept only a path inside this app, so sign-in can never bounce someone to another site. */
export function oauthReturnPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(value)) return "/";
  // A fixed parsing origin keeps route search validation safe during SSR.
  const origin = "https://app.invalid";
  try {
    const target = new URL(value, origin);
    if (target.origin !== origin || target.pathname.startsWith("//")) return "/";
    return target.pathname + target.search + target.hash;
  } catch {
    return "/";
  }
}

const KEY = "buzzspear.oauth.next";

/** Remember where a Claude connection request should resume after sign-in. */
export function rememberReturnPath(next: string) {
  const path = oauthReturnPath(next);
  if (path !== "/") window.sessionStorage.setItem(KEY, path);
}

/** The saved return path, once; null when there is none. */
export function takeReturnPath(): string | null {
  const raw = window.sessionStorage.getItem(KEY);
  if (!raw) return null;
  window.sessionStorage.removeItem(KEY);
  const path = oauthReturnPath(raw);
  return path === "/" ? null : path;
}
