// Scheduling display and conversion helpers.
//
// Times selected or displayed in the scheduling UI use the browser's local
// timezone. There is no school-timezone configuration in the frontend, so
// these helpers must never claim otherwise. Session end times are always
// the server-computed `ends_at`; nothing here derives authoritative ends.

export const WEEKDAY_LABELS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export const CONFLICT_MESSAGES = {
  LEARNER: "Learner examination sessions overlap in time",
  CLASS: "Class examination sessions overlap in time; an override reason is required",
  INVIGILATOR: "Invigilator has an overlapping examination session; an override reason is required",
};

export const CONFLICT_CODES = {
  LEARNER_OVERLAP: "LEARNER_OVERLAP",
  CLASS_OVERLAP: "CLASS_OVERLAP",
  INVIGILATOR_OVERLAP: "INVIGILATOR_OVERLAP",
  UNKNOWN: "UNKNOWN",
};

/**
 * Classify a server scheduling-conflict message. Matching is exact (after
 * trimming) against the documented backend service strings; anything else
 * is UNKNOWN and must never be treated as overridable.
 */
export function classifySchedulingConflict(message) {
  const text = typeof message === "string" ? message.trim() : "";
  if (text === CONFLICT_MESSAGES.LEARNER) return CONFLICT_CODES.LEARNER_OVERLAP;
  if (text === CONFLICT_MESSAGES.CLASS) return CONFLICT_CODES.CLASS_OVERLAP;
  if (text === CONFLICT_MESSAGES.INVIGILATOR) return CONFLICT_CODES.INVIGILATOR_OVERLAP;
  return CONFLICT_CODES.UNKNOWN;
}

export function isOverridableConflict(code) {
  return code === CONFLICT_CODES.CLASS_OVERLAP || code === CONFLICT_CODES.INVIGILATOR_OVERLAP;
}

export function formatWeekday(dayOfWeek) {
  const day = Number(dayOfWeek);
  if (!Number.isInteger(day) || day < 1 || day > 7) return "Unknown day";
  return WEEKDAY_LABELS[day - 1];
}

/** Display an `HH:mm[:ss]` backend time as `HH:mm`; pass through anything else safely. */
export function formatTimeOfDay(value) {
  if (typeof value !== "string" || !value.trim()) return "—";
  const match = value.trim().match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/);
  return match ? `${match[1]}:${match[2]}` : value.trim();
}

export function formatTimeRange(startTime, endTime) {
  return `${formatTimeOfDay(startTime)} – ${formatTimeOfDay(endTime)}`;
}

const pad2 = (value) => String(value).padStart(2, "0");

/**
 * Build an ISO timestamp with an explicit numeric offset from a
 * browser-local `datetime-local` value (`YYYY-MM-DDTHH:mm[:ss]`).
 *
 * The offset is computed from the *selected* date (via a local Date for
 * that date), so daylight-saving transitions between today and the
 * selected date cannot produce a wrong offset. The local wall-clock
 * components are preserved verbatim and paired with that date's offset;
 * `Z` is never appended to a local string. Returns null for empty,
 * malformed, or non-existent local dates/times.
 *
 * Ambiguity policy: during the fall-back DST transition a wall-clock
 * time occurs twice. JavaScript resolves it to one occurrence (the
 * engine's default) and the explicit offset written here pins that
 * chosen instant unambiguously — both occurrences are NOT supported or
 * selectable. Callers (forms) must handle the null case explicitly.
 */
export function localDateTimeToOffsetIso(localValue) {
  if (typeof localValue !== "string") return null;
  const match = localValue.trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const [, year, month, day, hour, minute, second = "00"] = match;
  const y = Number(year);
  const mo = Number(month);
  const d = Number(day);
  const h = Number(hour);
  const mi = Number(minute);
  const s = Number(second);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;

  const probe = new Date(y, mo - 1, d, h, mi, s);
  // Reject roll-overs (e.g. Feb 30 silently becoming Mar 2).
  if (
    probe.getFullYear() !== y || probe.getMonth() !== mo - 1 || probe.getDate() !== d
    || probe.getHours() !== h || probe.getMinutes() !== mi || probe.getSeconds() !== s
  ) {
    return null;
  }

  const offsetMinutes = -probe.getTimezoneOffset();
  const sign = offsetMinutes < 0 ? "-" : "+";
  const abs = Math.abs(offsetMinutes);
  const offset = `${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`;
  return `${year}-${month}-${day}T${hour}:${minute}:${second}${offset}`;
}

/** Format a server timestamp for display in the browser's local timezone. */
export function formatSessionTimestamp(value) {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not scheduled";
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatDurationMinutes(minutes) {
  const value = Number(minutes);
  if (!Number.isFinite(value) || value <= 0) return "—";
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/**
 * Human label for a record: the trimmed name when present, otherwise a
 * safe short-ID fallback (full ID when short, "Unknown" when neither).
 */
export function labelOrId(label, id) {
  if (typeof label === "string" && label.trim()) return label.trim();
  if (typeof id === "string" && id.trim()) {
    const trimmed = id.trim();
    return trimmed.length > 8 ? `${trimmed.slice(0, 8)}…` : trimmed;
  }
  return "Unknown";
}

/**
 * Fetch every page of a paginated list endpoint (100 rows per request)
 * for label resolution, up to `maxPages`. Returns the accumulated rows
 * plus `complete: false` when the endpoint has more pages than the cap,
 * so callers can surface that resolution is partial instead of silently
 * treating the first page(s) as the complete dataset. `loader` receives
 * `{ page, limit }` and resolves to the unwrapped `{ data, meta }`.
 */
export async function fetchAllPages(loader, { pageSize = 100, maxPages = 10 } = {}) {
  const first = await loader({ page: 1, limit: pageSize });
  const rows = Array.isArray(first?.data) ? [...first.data] : [];
  const totalPages = Math.max(first?.meta?.total_pages ?? 1, 1);
  const lastPage = Math.min(totalPages, maxPages);
  for (let page = 2; page <= lastPage; page += 1) {
    const next = await loader({ page, limit: pageSize });
    if (Array.isArray(next?.data)) rows.push(...next.data);
  }
  return { rows, complete: totalPages <= maxPages, totalPages };
}

/**
 * Targeted invalidation after a timetable mutation: the timetables list
 * plus, when an id is known, its detail and conflict diagnostics. Keys
 * stay under the ["scheduling", ...] namespace (no broad invalidation).
 */
export async function invalidateTimetableQueries(queryClient, timetableId) {
  const tasks = [queryClient.invalidateQueries({ queryKey: ["scheduling", "timetables"] })];
  if (timetableId) {
    tasks.push(queryClient.invalidateQueries({ queryKey: ["scheduling", "timetable", timetableId] }));
    tasks.push(queryClient.invalidateQueries({ queryKey: ["scheduling", "conflicts", timetableId] }));
  }
  await Promise.all(tasks);
}

export function shortId(id) {
  if (typeof id !== "string" || !id.trim()) return "Unknown";
  const trimmed = id.trim();
  return trimmed.length > 8 ? `${trimmed.slice(0, 8)}…` : trimmed;
}
