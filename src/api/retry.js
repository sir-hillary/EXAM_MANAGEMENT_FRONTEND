// Cross-origin responses may omit Retry-After from the browser-visible headers.
export function retryDeadline(headers, path, now = Date.now()) {
  const raw = String(headers?.get?.("retry-after") ?? headers?.["retry-after"] ?? headers?.["Retry-After"] ?? "").trim();
  const fallback = path === "/auth/login" || path === "/auth/change-password" ||
    path?.endsWith("-invitations/accept") ? 900 : 60;
  const target = /^\d+$/.test(raw) ? now + Number(raw) * 1000 :
    raw.endsWith("GMT") ? Date.parse(raw) : NaN;
  return Number.isSafeInteger(target) && target >= now && target - now <= 86400000
    ? Math.max(target, now + 1000) : now + fallback * 1000;
}

export function temporary(error) {
  return error && (!error.status || [408, 429, 500, 502, 503, 504].includes(error.status));
}

export function waitLabel(seconds) {
  return seconds >= 60 ? Math.floor(seconds / 60) + "m " + seconds % 60 + "s" : seconds + "s";
}
