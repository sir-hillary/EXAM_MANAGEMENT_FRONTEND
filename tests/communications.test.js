import test from "node:test";
import assert from "node:assert/strict";
import client from "../src/api/client.js";
import { communicationsApi } from "../src/api/communications.api.js";
import { cleanAttendanceParams } from "../src/api/attendance.api.js";
import { createAnnouncementFormSchema, localInputToIso } from "../src/features/communications/communicationsSchemas.js";

test("communications API uses mounted routes, verbs, bodies and cleaned params", async () => {
  const adapter = client.defaults.adapter;
  const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => "test-token" } });
  const requests = [];
  client.defaults.adapter = async (config) => {
    requests.push(config);
    return { data: { data: [] }, status: 200, statusText: "OK", headers: {}, config };
  };
  try {
    await communicationsApi.createAnnouncement({
      title: "Notice",
      body: "Body",
      audience: "CLASS",
      class_ids: ["class-1"],
      status: "SCHEDULED",
      publish_at: "2026-10-06T08:00:00.000Z",
    });
    await communicationsApi.listAnnouncements({ page: 2, limit: 20, status: "", class_id: "class-1", zero: 0, flag: false });
    await communicationsApi.getAnnouncement("announcement 1");
    await communicationsApi.updateAnnouncement("announcement-1", { title: "Edited" });
    await communicationsApi.deleteAnnouncement("announcement-1");
    await communicationsApi.publishAnnouncement("announcement-1");
    await communicationsApi.withdrawAnnouncement("announcement-1", { reason: "Sent in error" });
    await communicationsApi.listRecipients("announcement-1", { page: 1, limit: 20, filter: "" });
    await communicationsApi.listNotifications({ page: 1, unread: "true", date_from: "2026-12-01" });
    await communicationsApi.unreadCount();
    await communicationsApi.markNotificationRead("notification 1");
    await communicationsApi.markAllNotificationsRead();

    assert.deepEqual(requests.map(({ method, url }) => [method, url]), [
      ["post", "/communications/announcements"],
      ["get", "/communications/announcements"],
      ["get", "/communications/announcements/announcement%201"],
      ["patch", "/communications/announcements/announcement-1"],
      ["delete", "/communications/announcements/announcement-1"],
      ["post", "/communications/announcements/announcement-1/publish"],
      ["post", "/communications/announcements/announcement-1/withdraw"],
      ["get", "/communications/announcements/announcement-1/recipients"],
      ["get", "/communications/notifications"],
      ["get", "/communications/notifications/unread-count"],
      ["post", "/communications/notifications/notification%201/read"],
      ["post", "/communications/notifications/read-all"],
    ]);
    assert.deepEqual(JSON.parse(requests[0].data), {
      title: "Notice",
      body: "Body",
      audience: "CLASS",
      class_ids: ["class-1"],
      status: "SCHEDULED",
      publish_at: "2026-10-06T08:00:00.000Z",
    });
    // Empty strings stripped; meaningful zero/false values preserved.
    assert.deepEqual(requests[1].params, { page: 2, limit: 20, class_id: "class-1", zero: 0, flag: false });
    assert.deepEqual(requests[7].params, { page: 1, limit: 20 });
    assert.deepEqual(requests[8].params, { page: 1, unread: "true", date_from: "2026-12-01" });
    assert.deepEqual(JSON.parse(requests[6].data), { reason: "Sent in error" });
    assert.deepEqual(cleanAttendanceParams({ a: "", b: undefined, c: null, d: 0, e: false }), { d: 0, e: false });
  } finally {
    client.defaults.adapter = adapter;
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else delete globalThis.localStorage;
  }
});

test("communications form validation mirrors backend limits and datetime conversion", () => {
  const base = { title: "Notice", body: "Body", audience: "CLASS", class_ids: ["c1"], status: "DRAFT" };
  assert.equal(createAnnouncementFormSchema.safeParse(base).success, true);
  assert.equal(createAnnouncementFormSchema.safeParse({ ...base, title: "x".repeat(201) }).success, false);
  assert.equal(createAnnouncementFormSchema.safeParse({ ...base, body: "x".repeat(2001) }).success, false);
  assert.equal(createAnnouncementFormSchema.safeParse({ ...base, audience: "SCHOOLWIDE", class_ids: ["c1"] }).success, false);
  assert.equal(createAnnouncementFormSchema.safeParse({ ...base, audience: "CLASS", class_ids: [] }).success, false);
  assert.equal(createAnnouncementFormSchema.safeParse({ ...base, class_ids: ["c1", "c1"] }).success, false);
  assert.equal(createAnnouncementFormSchema.safeParse({ ...base, status: "SCHEDULED" }).success, false);
  assert.equal(createAnnouncementFormSchema.safeParse({ ...base, publish_at: "2026-10-06T08:00" }).success, false);

  const future = new Date(Date.now() + 3600_000);
  const local = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, "0")}-${String(future.getDate()).padStart(2, "0")}T${String(future.getHours()).padStart(2, "0")}:${String(future.getMinutes()).padStart(2, "0")}`;
  assert.equal(createAnnouncementFormSchema.safeParse({ ...base, status: "SCHEDULED", publish_at: local }).success, true);
  // Expiry before publication is rejected.
  const pastLocal = "2000-01-01T08:00";
  assert.equal(
    createAnnouncementFormSchema.safeParse({ ...base, status: "SCHEDULED", publish_at: local, expires_at: pastLocal }).success,
    false,
  );
  // Local wall-clock input converts to an offset-bearing ISO timestamp.
  const iso = localInputToIso(local);
  assert.match(iso, /T.*(Z|[+-]\d{2}:\d{2})$/);
  assert.equal(Number.isNaN(new Date(iso).getTime()), false);
});
