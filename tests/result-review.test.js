import test from "node:test";
import assert from "node:assert/strict";
import client from "../src/api/client.js";
import { examinationResultsApi as api } from "../src/api/examinationResults.api.js";
import { resultActions, resultStatus } from "../src/features/results/resultRules.js";
import { learnerPortalApi } from "../src/api/learnerPortal.api.js";

test("result actions respect lifecycle, completeness and staleness", () => {
  const complete = { calculation_status: "COMPLETE", stale: false };
  assert.deepEqual(resultActions({ ...complete, lifecycle_status: "DRAFT" }), ["submit"]);
  assert.deepEqual(resultActions({ ...complete, lifecycle_status: "SUBMITTED" }), ["approve", "reopen"]);
  assert.deepEqual(resultActions({ ...complete, lifecycle_status: "APPROVED" }), ["publish", "reopen"]);
  assert.deepEqual(resultActions({ ...complete, lifecycle_status: "PUBLISHED" }), ["reopen"]);
  assert.deepEqual(resultActions({ ...complete, lifecycle_status: "APPROVED", stale: true }), ["reopen"]);
  assert.deepEqual(resultActions({ lifecycle_status: "DRAFT", stale: false, calculation_status: "BLOCKED_EXEMPTION" }), []);
  assert.equal(resultStatus({ ...complete, stale: true, lifecycle_status: "PUBLISHED" }), "Stale");
});

test("result API uses scoped backend endpoints and sends only the reopening reason", async () => {
  const originalAdapter = client.defaults.adapter;
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true, value: { getItem: () => "test-token" },
  });
  const requests = [];
  client.defaults.adapter = async (config) => {
    requests.push(config);
    return { data: { data: [] }, status: 200, statusText: "OK", headers: {}, config };
  };
  try {
    await api.subjectResults("exam", "class", "subject", 2);
    await api.transition("exam", "class", "result", "reopen", "Correct paper");
    await api.transition("exam", "class", "result", "publish");
    await learnerPortalApi.published("learner", 3);
    assert.equal(requests[0].url, "/results/examinations/exam/classes/class/subjects/subject");
    assert.deepEqual(requests[0].params, { page: 2, limit: 20 });
    assert.equal(requests[0].headers.Authorization, undefined);
    assert.equal(requests[0].withCredentials, true);
    assert.equal(requests[0].headers["X-EMS-Client"], "browser");
    assert.equal(requests[1].url, "/results/examinations/exam/classes/class/records/result/reopen");
    assert.deepEqual(JSON.parse(requests[1].data), { reason: "Correct paper" });
    assert.deepEqual(JSON.parse(requests[2].data), {});
    assert.equal(requests[3].url, "/results/learners/learner/published");
    assert.deepEqual(requests[3].params, { page: 3, limit: 20 });
  } finally {
    client.defaults.adapter = originalAdapter;
    if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
    else delete globalThis.localStorage;
  }
});

test("calculation, readiness, result history and guardian profile use mounted contracts", async () => {
  const originalAdapter = client.defaults.adapter;
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true, value: { getItem: () => "test-token" },
  });
  const requests = [];
  client.defaults.adapter = async (config) => {
    requests.push(config);
    return { data: { data: [] }, status: 200, statusText: "OK", headers: {}, config };
  };
  try {
    await api.readiness("exam", "class");
    await api.calculateSubjects("exam", "class");
    await api.calculateSubject("exam", "class", "subject", "learner");
    await api.calculateOverall("exam", "class");
    await api.calculateOverallLearner("exam", "class", "learner");
    await api.overallResults("exam", "class", 2);
    await api.history("exam", "class", "record", "history", 3);
    await api.history("exam", "class", "record", "lifecycle", 1);
    await api.transition("exam", "class", "record", "submit");
    await api.transition("exam", "class", "record", "approve");
    await learnerPortalApi.guardianMe();
    await learnerPortalApi.guardianLearners({ page: 2, limit: 100 });
    assert.deepEqual(requests.map(({ method, url }) => [method, url]), [
      ["get", "/results/examinations/exam/classes/class/readiness"],
      ["post", "/results/examinations/exam/classes/class/subjects/calculate"],
      ["post", "/results/examinations/exam/classes/class/subjects/subject/learners/learner/calculate"],
      ["post", "/results/examinations/exam/classes/class/overall/calculate"],
      ["post", "/results/examinations/exam/classes/class/overall/learners/learner/calculate"],
      ["get", "/results/examinations/exam/classes/class/overall"],
      ["get", "/results/examinations/exam/classes/class/records/record/history"],
      ["get", "/results/examinations/exam/classes/class/records/record/lifecycle"],
      ["post", "/results/examinations/exam/classes/class/records/record/submit"],
      ["post", "/results/examinations/exam/classes/class/records/record/approve"],
      ["get", "/identity/guardians/me"],
      ["get", "/identity/guardians/me/learners"],
    ]);
    assert.deepEqual(JSON.parse(requests[1].data), {});
    assert.deepEqual(JSON.parse(requests[2].data), {});
    assert.deepEqual(JSON.parse(requests[3].data), {});
    assert.deepEqual(JSON.parse(requests[4].data), {});
    assert.deepEqual(requests[6].params, { page: 3, limit: 20 });
    assert.deepEqual(requests[7].params, { page: 1, limit: 20 });
    assert.deepEqual(JSON.parse(requests[8].data), {});
    assert.deepEqual(JSON.parse(requests[9].data), {});
    assert.deepEqual(requests[11].params, { page: 2, limit: 100 });
  } finally {
    client.defaults.adapter = originalAdapter;
    if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
    else delete globalThis.localStorage;
  }
});

test("wrong credentials retain the session, while an expired session is cleared", async () => {
  const originalAdapter = client.defaults.adapter;
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const removed = [];
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true, value: { getItem: () => "test-token", removeItem: (key) => removed.push(key) },
  });
  const events = [];
  Object.defineProperty(globalThis, "window", { configurable: true, value: { dispatchEvent: e => events.push(e.type) } });
  client.defaults.adapter = async (config) => {
    throw { config, response: { status: 401, data: { error: config.url === "/auth/change-password" ? "Current password is incorrect" : "Not authorized" } } };
  };
  try {
    await assert.rejects(client.post("/auth/login", {}), { status: 401, message: "Not authorized" });
    await assert.rejects(client.post("/auth/change-password", {}), { status: 401, message: "Current password is incorrect" });
    assert.deepEqual(removed, []);
    assert.deepEqual(events, []);
    await assert.rejects(client.get("/identity/learners/me"), { status: 401, message: "Not authorized" });
    assert.deepEqual(removed, ["ems.session", "token", "user"]);
    assert.deepEqual(events, ["session-ended"]);
  } finally {
    client.defaults.adapter = originalAdapter;
    if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
    else delete globalThis.localStorage;
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete globalThis.window;
  }
});
