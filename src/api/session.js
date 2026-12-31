// The persistent marker synchronizes tabs. It grants no access to the API.
export const sessionKey = "ems.session";
let active;
let csrf;
let revision = 0;

// Keep the cookie and tab marker while invalidating work begun under old permissions.
export const accessRevision = () => revision;
export function invalidateAccess() {
  revision++;
}

export function bindSession(marker, proof) {
  active = marker;
  csrf = proof;
}

export function sessionMarker() {
  const marker = localStorage.getItem(sessionKey);
  if (active !== undefined && active !== marker) throw new Error("Session changed. Reload the page.");
  return marker;
}

export function isCurrent(marker) {
  return marker === localStorage.getItem(sessionKey) && (active === undefined || active === marker);
}

export function browserHeaders() {
  return { "X-EMS-Client": "browser", ...(csrf ? { "X-CSRF-Token": csrf } : {}) };
}

export function endSession() {
  if (active === undefined || isCurrent(active)) {
    localStorage.removeItem(sessionKey);
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  }
  bindSession(null);
  window.dispatchEvent(new Event("session-ended"));
}
