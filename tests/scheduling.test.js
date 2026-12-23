import test from "node:test";
import assert from "node:assert/strict";
import client from "../src/api/client.js";
import { schedulingApi } from "../src/api/scheduling.api.js";
import {
  classifySchedulingConflict,
  CONFLICT_CODES,
  CONFLICT_MESSAGES,
  formatDurationMinutes,
  formatSessionTimestamp,
  formatTimeOfDay,
  formatTimeRange,
  fetchAllPages,
  formatWeekday,
  isOverridableConflict,
  labelOrId,
  localDateTimeToOffsetIso,
  shortId,
} from "../src/features/scheduling/scheduling.utils.js";

// ── Timestamp conversion ─────────────────────────────────────────────────────

test("localDateTimeToOffsetIso preserves wall-clock time with an explicit offset", () => {
  const iso = localDateTimeToOffsetIso("2026-10-05T09:30");
  assert.match(iso, /^2026-10-05T09:30:00[+-]\d{2}:\d{2}$/);
  // Round-trips to the same local wall-clock instant.
  const parsed = new Date(iso);
  assert.equal(parsed.getFullYear(), 2026);
  assert.equal(parsed.getMonth(), 9);
  assert.equal(parsed.getDate(), 5);
  assert.equal(parsed.getHours(), 9);
  assert.equal(parsed.getMinutes(), 30);
});

test("localDateTimeToOffsetIso uses the selected date's offset, not today's", () => {
  // DST transitions differ by hemisphere/season; whatever the offset is for
  // the selected local date, the conversion must use that date's offset.
  const local = "2026-01-15T08:00";
  const iso = localDateTimeToOffsetIso(local);
  const probe = new Date(2026, 0, 15, 8, 0, 0);
  const expectedMinutes = -probe.getTimezoneOffset();
  const sign = expectedMinutes < 0 ? "-" : "+";
  const abs = Math.abs(expectedMinutes);
  const expected = `2026-01-15T08:00:00${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
  assert.equal(iso, expected);
  assert.equal(new Date(iso).getTime(), probe.getTime());
});

test("localDateTimeToOffsetIso accepts seconds and rejects invalid input", () => {
  assert.match(localDateTimeToOffsetIso("2026-10-05T09:30:45"), /T09:30:45[+-]\d{2}:\d{2}$/);
  assert.equal(localDateTimeToOffsetIso(""), null);
  assert.equal(localDateTimeToOffsetIso(null), null);
  assert.equal(localDateTimeToOffsetIso(undefined), null);
  assert.equal(localDateTimeToOffsetIso("2026-10-05 09:30"), null);
  assert.equal(localDateTimeToOffsetIso("2026-02-30T09:30"), null);
  assert.equal(localDateTimeToOffsetIso("2026-13-05T09:30"), null);
  assert.equal(localDateTimeToOffsetIso("2026-10-05T24:30"), null);
  assert.equal(localDateTimeToOffsetIso("2026-10-05T09:60"), null);
});

test("DST edges under an injected America/New_York timezone", () => {
  const proc = globalThis.process;
  const previousTz = proc.env.TZ;
  proc.env.TZ = "America/New_York";
  try {
    // Ordinary winter/summer conversions use that date's offset.
    assert.equal(localDateTimeToOffsetIso("2026-01-15T08:00"), "2026-01-15T08:00:00-05:00");
    assert.equal(localDateTimeToOffsetIso("2026-07-15T08:00"), "2026-07-15T08:00:00-04:00");
    // Spring-forward: 02:30 on 2026-03-08 does not exist locally -> null,
    // never a silently shifted instant.
    assert.equal(localDateTimeToOffsetIso("2026-03-08T02:30"), null);
    assert.equal(localDateTimeToOffsetIso("2026-03-08T01:30"), "2026-03-08T01:30:00-05:00");
    assert.equal(localDateTimeToOffsetIso("2026-03-08T03:30"), "2026-03-08T03:30:00-04:00");
    // Fall-back: 01:30 on 2026-11-01 is ambiguous. JavaScript resolves it
    // to ONE occurrence (here the first, EDT -04:00); the utility does not
    // support selecting both occurrences, and the explicit offset pins
    // the chosen instant so it round-trips exactly.
    const ambiguous = localDateTimeToOffsetIso("2026-11-01T01:30");
    assert.equal(ambiguous, "2026-11-01T01:30:00-04:00");
    const roundTripped = new Date(ambiguous);
    assert.equal(roundTripped.getHours(), 1);
    assert.equal(roundTripped.getMinutes(), 30);
    assert.equal(localDateTimeToOffsetIso("2026-11-01T02:30"), "2026-11-01T02:30:00-05:00");
  } finally {
    if (previousTz === undefined) delete proc.env.TZ;
    else proc.env.TZ = previousTz;
  }
});

test("fetchAllPages accumulates pages and reports incompleteness past the cap", async () => {
  const calls = [];
  const loader = ({ page, limit }) => {
    calls.push({ page, limit });
    return Promise.resolve({
      data: [{ id: `row-${page}` }],
      meta: { page, limit, total: 25, total_pages: 3 },
    });
  };
  const complete = await fetchAllPages(loader, { pageSize: 10, maxPages: 10 });
  assert.deepEqual(complete.rows.map((r) => r.id), ["row-1", "row-2", "row-3"]);
  assert.equal(complete.complete, true);
  assert.deepEqual(calls, [{ page: 1, limit: 10 }, { page: 2, limit: 10 }, { page: 3, limit: 10 }]);

  const capped = await fetchAllPages(loader, { pageSize: 10, maxPages: 2 });
  assert.equal(capped.rows.length, 2);
  assert.equal(capped.complete, false);

  const empty = await fetchAllPages(() => Promise.resolve({ data: [], meta: { total_pages: 1 } }));
  assert.deepEqual(empty, { rows: [], complete: true, totalPages: 1 });
});

// ── Formatting ───────────────────────────────────────────────────────────────

test("weekday, time and duration formatting are safe for missing values", () => {
  assert.equal(formatWeekday(1), "Monday");
  assert.equal(formatWeekday(7), "Sunday");
  assert.equal(formatWeekday(0), "Unknown day");
  assert.equal(formatWeekday("x"), "Unknown day");
  assert.equal(formatTimeOfDay("08:00:00"), "08:00");
  assert.equal(formatTimeOfDay("08:00"), "08:00");
  assert.equal(formatTimeOfDay(""), "—");
  assert.equal(formatTimeOfDay(null), "—");
  assert.equal(formatTimeRange("08:00:00", "09:30:00"), "08:00 – 09:30");
  assert.equal(formatDurationMinutes(120), "2h");
  assert.equal(formatDurationMinutes(150), "2h 30m");
  assert.equal(formatDurationMinutes(45), "45m");
  assert.equal(formatDurationMinutes(0), "—");
  assert.equal(formatDurationMinutes(null), "—");
});

test("session timestamp formatting handles missing and invalid values", () => {
  assert.equal(formatSessionTimestamp(null), "Not scheduled");
  assert.equal(formatSessionTimestamp(""), "Not scheduled");
  assert.equal(formatSessionTimestamp("not-a-date"), "Not scheduled");
  assert.match(formatSessionTimestamp("2026-10-05T09:00:00+00:00"), /5 Oct 2026/);
});

test("labelOrId and shortId fall back safely", () => {
  assert.equal(labelOrId("Grade 1A", "some-id"), "Grade 1A");
  assert.equal(labelOrId("  ", "1234567890"), "12345678…");
  assert.equal(labelOrId(null, "abc"), "abc");
  assert.equal(labelOrId(null, null), "Unknown");
  assert.equal(shortId("1234567890"), "12345678…");
  assert.equal(shortId(""), "Unknown");
  assert.equal(shortId(undefined), "Unknown");
});

// ── Conflict classification ──────────────────────────────────────────────────

test("classifies the three documented backend conflict messages exactly", () => {
  assert.equal(classifySchedulingConflict(CONFLICT_MESSAGES.LEARNER), CONFLICT_CODES.LEARNER_OVERLAP);
  assert.equal(classifySchedulingConflict(CONFLICT_MESSAGES.CLASS), CONFLICT_CODES.CLASS_OVERLAP);
  assert.equal(classifySchedulingConflict(CONFLICT_MESSAGES.INVIGILATOR), CONFLICT_CODES.INVIGILATOR_OVERLAP);
  // Trims surrounding whitespace, as server messages may vary in transit.
  assert.equal(classifySchedulingConflict(`  ${CONFLICT_MESSAGES.CLASS} `), CONFLICT_CODES.CLASS_OVERLAP);
});

test("unknown, partial and empty messages are never overridable", () => {
  assert.equal(classifySchedulingConflict("Something else went wrong"), CONFLICT_CODES.UNKNOWN);
  assert.equal(classifySchedulingConflict("Learner examination sessions overlap"), CONFLICT_CODES.UNKNOWN);
  assert.equal(classifySchedulingConflict(""), CONFLICT_CODES.UNKNOWN);
  assert.equal(classifySchedulingConflict(null), CONFLICT_CODES.UNKNOWN);
  assert.equal(classifySchedulingConflict(undefined), CONFLICT_CODES.UNKNOWN);
  assert.equal(isOverridableConflict(CONFLICT_CODES.LEARNER_OVERLAP), false);
  assert.equal(isOverridableConflict(CONFLICT_CODES.CLASS_OVERLAP), true);
  assert.equal(isOverridableConflict(CONFLICT_CODES.INVIGILATOR_OVERLAP), true);
  assert.equal(isOverridableConflict(CONFLICT_CODES.UNKNOWN), false);
});

// ── API wrapper paths (stubbed client, same convention as other suites) ────

test("scheduling wrapper uses exact backend paths, cleans params and unwraps", async () => {
  const calls = [];
  const original = client.get;
  client.get = (path, config) => {
    calls.push({ path, params: config?.params });
    return Promise.resolve({ data: { data: [], meta: { total: 0 } } });
  };
  try {
    await schedulingApi.classes({ page: 1, limit: 20, academic_year_id: "" });
    await schedulingApi.timetables({ page: 2, status: undefined, class_id: "cls-1" });
    await schedulingApi.timetable("tt-1");
    await schedulingApi.timetableEntries("tt-1", { page: 1, limit: 50 });
    await schedulingApi.timetableConflicts("tt-1");
    await schedulingApi.sessions({ paper_id: "paper-1", date_from: null });
    await schedulingApi.session("ses-1");
  } finally {
    client.get = original;
  }

  assert.deepEqual(calls.map((c) => c.path), [
    "/scheduling/classes",
    "/scheduling/timetables",
    "/scheduling/timetables/tt-1",
    "/scheduling/timetables/tt-1/entries",
    "/scheduling/timetables/tt-1/conflicts",
    "/scheduling/examination-sessions",
    "/scheduling/examination-sessions/ses-1",
  ]);
  assert.deepEqual(calls[0].params, { page: 1, limit: 20 });
  assert.deepEqual(calls[1].params, { page: 2, class_id: "cls-1" });
  assert.deepEqual(calls[5].params, { paper_id: "paper-1" });
});

test("conflicts and examination session details expose the record inside the response body", async () => {
  const original = client.get;
  const conflicts = { teacher_conflicts: [{ entry_id: "entry-1", other_timetable_id: "tt-2" }] };
  const session = { id: "ses-1", status: "PUBLISHED" };
  try {
    client.get = async () => ({ data: { data: conflicts } });
    assert.deepEqual(await schedulingApi.timetableConflicts("tt-1"), conflicts);
    client.get = async () => ({ data: { data: session } });
    assert.deepEqual(await schedulingApi.session(session.id), session);
  } finally {
    client.get = original;
  }
});

test("builder gestures coalesce repeated edits and never partially paint a range with missing times", async () => {
  const { applyStroke, operationsFor, periodTimes } = await import("../src/features/scheduling/timetableDraft.js");
  const original = new Map();
  const start = { day_of_week: 1, period: 1 };
  const end = { day_of_week: 5, period: 2 };
  const times = periodTimes([
    { period: 1, start_time: "08:00", end_time: "08:40" },
    { period: 2, start_time: "08:45", end_time: "09:25" },
    { period: 2, start_time: "09:00", end_time: "09:40" },
  ]);
  const options = { times, mode: "paint", venue: "", brush: { teacher_id: "teacher", class_subject_allocation_id: "math" } };
  assert.throws(() => applyStroke(original, start, end, options), /period 2/);
  assert.equal(original.size, 0);
  times[2] = { start_time: "08:45", end_time: "09:25" };
  const painted = applyStroke(original, end, start, options);
  const repeated = applyStroke(painted, start, end, options);
  assert.equal(operationsFor(original, repeated).length, 10);
  assert.deepEqual(operationsFor(original, applyStroke(repeated, start, end, { mode: "erase" })), []);
});
