import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import client from "../src/api/client.js";
import { schedulingApi } from "../src/api/scheduling.api.js";
import { useAuth } from "../src/context/AuthContext";
import {
  useTimetableCoverage, useTimetablePalette, usePreviewTimetableEntries, useBatchTimetableEntries,
  useSaveTimetableRequirement, useRemoveTimetableRequirement, useUpdateTimetableDates,
  usePublishTimetable, useReopenTimetable,
} from "../src/hooks/useTimetableBuilder.js";

vi.mock("../src/context/AuthContext", () => ({ useAuth: vi.fn() }));

const revision = "9007199254740993";
const input = { expected_revision: revision, operations: [{ op: "remove", entry_id: "e", day_of_week: 1, period: 1 }] };
const base = "/scheduling/timetables/t%2F1";
const original = client.defaults.adapter;
let cache;
let adapter;
function wrapper({ children }) {
  return <QueryClientProvider client={cache}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  useAuth.mockReturnValue({ role: "admin", user: { id: "admin" } });
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  adapter = vi.fn(async () => ({ status: 200, data: { data: { timetable_id: "t/1", revision } } }));
  client.defaults.adapter = adapter;
});
afterEach(() => {
  cleanup();
  cache.clear();
  client.defaults.adapter = original;
});

it("unwraps coverage and palette once and scopes reads to role and timetable", async () => {
  const { result, rerender } = renderHook((id) => ({
    coverage: useTimetableCoverage(id), palette: useTimetablePalette(id),
  }), { wrapper, initialProps: null });
  expect(adapter).not.toHaveBeenCalled();
  rerender("t/1");
  await waitFor(() => expect(result.current.palette.data?.revision).toBe(revision));
  expect(result.current.coverage.data).toEqual({ timetable_id: "t/1", revision });
  expect(adapter.mock.calls.map(([config]) => config.url)).toEqual([base + "/coverage", base + "/palette"]);
  useAuth.mockReturnValue({ role: "teacher", user: { id: "teacher" } });
  rerender("t/1");
  await waitFor(() => expect(result.current.coverage.isSuccess).toBe(true));
  expect(result.current.palette.data).toBeUndefined();
  expect(adapter).toHaveBeenCalledTimes(3);
  expect(adapter.mock.lastCall[0].url).toBe(base + "/coverage");
});

it.each(["teacher", "parent", "learner"])("blocks %s builder actions before dispatch", async role => {
  useAuth.mockReturnValue({ role });
  const { result } = renderHook(() => useBatchTimetableEntries("t/1"), { wrapper });
  await act(async () => { await expect(result.current.mutateAsync(input)).rejects.toThrow("administrator"); });
  expect(adapter).not.toHaveBeenCalled();
});

it("sends zero and exact revision strings, encoding allocation IDs and preserving removal messages", async () => {
  const { result } = renderHook(() => ({
    save: useSaveTimetableRequirement("t/1"), remove: useRemoveTimetableRequirement("t/1"),
  }), { wrapper });
  const values = { allocationId: "a/b", expected_revision: revision };
  await act(async () => {
    await result.current.save.mutateAsync({ ...values, minimum_lessons: 0 });
    const body = { message: "Weekly lesson requirement removed", data: { timetable_id: "t/1", revision } };
    adapter.mockResolvedValueOnce({ data: body, status: 200 });
    expect(await result.current.remove.mutateAsync(values)).toEqual(body);
  });
  const [put, del] = adapter.mock.calls.map(([config]) => config);
  expect(put).toMatchObject({ method: "put", url: base + "/requirements/a%2Fb" });
  expect(JSON.parse(put.data)).toEqual({ minimum_lessons: 0, expected_revision: revision });
  expect(del).toMatchObject({ method: "delete", url: put.url, params: { expected_revision: revision } });
  expect(del.data).toBeUndefined();
});

it("keeps advisory findings separate and invalidates only related caches after save", async () => {
  const resources = ["timetable", "entries", "conflicts", "palette", "coverage"];
  const keys = resources.map(key => ["scheduling", key, "t/1"]);
  keys.push(["scheduling", "timetables", { page: 2 }]);
  const other = ["scheduling", "coverage", "other"];
  for (const key of [...keys, other]) cache.setQueryData(key, {});
  const { result } = renderHook(() => ({
    preview: usePreviewTimetableEntries("t/1"), batch: useBatchTimetableEntries("t/1"),
  }), { wrapper });
  const advice = { data: { valid: false, advisory: true, conflicts: [{ code: "CLASS_OVERLAP" }] } };
  adapter.mockResolvedValueOnce({ data: advice, status: 200 });
  await act(async () => {
    expect(await result.current.preview.mutateAsync(input)).toEqual(advice);
    for (const key of keys) expect(cache.getQueryState(key).isInvalidated).toBe(false);
    await result.current.batch.mutateAsync(input);
  });
  for (const key of keys) expect(cache.getQueryState(key).isInvalidated).toBe(true);
  expect(cache.getQueryState(other).isInvalidated).toBe(false);
  expect(adapter.mock.calls.map(([config]) => config.url)).toEqual([base + "/entries/preview", base + "/entries/batch"]);
  for (const [config] of adapter.mock.calls) expect(JSON.parse(config.data)).toEqual(input);
});

it("preserves structured stale revision errors without retrying edits", async () => {
  const details = { code: "TIMETABLE_REVISION_CONFLICT", current_revision: "42" };
  adapter.mockRejectedValueOnce({ response: { status: 409, data: { error: "Stale", details } } });
  const key = ["scheduling", "timetable", "t/1"];
  cache.setQueryData(key, {});
  const { result } = renderHook(() => useBatchTimetableEntries("t/1"), { wrapper });
  await act(async () => {
    await expect(result.current.mutateAsync(input)).rejects.toEqual({ status: 409, message: "Stale", details });
  });
  expect(adapter).toHaveBeenCalledTimes(1);
  expect(cache.getQueryState(key).isInvalidated).toBe(true);
});

it("passes lifecycle revisions through and preserves legacy publish", async () => {
  const { result } = renderHook(() => ({
    dates: useUpdateTimetableDates("t/1"), publish: usePublishTimetable("t/1"), reopen: useReopenTimetable("t/1"),
  }), { wrapper });
  const body = { expected_revision: revision };
  const dates = { ...body, effective_to: null };
  const reason = { ...body, reason: "Review" };
  await act(async () => {
    await result.current.dates.mutateAsync(dates);
    await result.current.publish.mutateAsync(body);
    await result.current.reopen.mutateAsync(reason);
    await schedulingApi.publishTimetable("t/1");
  });
  expect(adapter.mock.calls.map(([config]) => JSON.parse(config.data))).toEqual([dates, body, reason, {}]);
});
