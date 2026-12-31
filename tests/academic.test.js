import test from "node:test";
import assert from "node:assert/strict";
import client from "../src/api/client.js";
import { academicApi as api, learnerAccountsApi } from "../src/api/academic.api.js";
import { schemas } from "../src/features/academic/academicSchemas.js";

test("academic API sends canonical routes, verbs, parameters and bodies", async () => {
  const adapter = client.defaults.adapter;
  const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => "test-token" } });
  const requests = [];
  client.defaults.adapter = async (config) => {
    requests.push(config);
    return { data: { data: [] }, status: 200, statusText: "OK", headers: {}, config };
  };
  try {
    await api.years({ page: 2, limit: 20, status: "ACTIVE" });
    await api.createTerm("year", { term_number: 1 });
    await api.updateGrade("grade", { name: "New" });
    await api.classLearners("class", { search: "Ada" });
    await api.placeLearner("learner", { class_id: "class", starts_on: "2026-01-01", reason: "Admission" });
    await api.transitionPlacement("learner", { operation: "COMPLETION", effective_on: "2026-12-01", reason: "Completed" });
    await learnerAccountsApi.learner("learner");
    await learnerAccountsApi.action("learner", "deactivate", "Audit reason");
    assert.deepEqual(requests.map(({ method, url }) => [method, url]), [
      ["get", "/academic/years"], ["post", "/academic/years/year/terms"],
      ["patch", "/academic/grades/grade"], ["get", "/academic/classes/class/learners"],
      ["post", "/academic/learners/learner/placements"],
      ["post", "/academic/learners/learner/placements/transitions"],
      ["get", "/identity/learners/learner"], ["post", "/identity/learners/learner/account/deactivate"],
    ]);
    assert.deepEqual(requests[0].params, { page: 2, limit: 20, status: "ACTIVE" });
    assert.equal(requests[0].headers.Authorization, undefined);
    assert.equal(requests[0].withCredentials, true);
    assert.equal(requests[0].headers["X-EMS-Client"], "browser");
    assert.deepEqual(JSON.parse(requests[5].data), { operation: "COMPLETION", effective_on: "2026-12-01", reason: "Completed" });
    assert.deepEqual(JSON.parse(requests[7].data), { reason: "Audit reason" });
  } finally {
    client.defaults.adapter = adapter;
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else delete globalThis.localStorage;
  }
});

test("academic forms enforce backend lengths, dates, numeric and placement constraints", () => {
  const uuid = "c9d46a09-1624-4ba2-832e-9058181458b3";
  assert.equal(schemas.years.safeParse({ code: "  ", name: "Year", starts_on: "2026-01-01", ends_on: "2026-12-31" }).success, false);
  assert.equal(schemas.years.safeParse({ code: "2026", name: "Year", starts_on: "2026-02-30", ends_on: "2026-12-31" }).success, false);
  assert.equal(schemas.years.safeParse({ code: "2026", name: "Year", starts_on: "2026-12-31", ends_on: "2026-01-01" }).success, false);
  assert.equal(schemas.grades.safeParse({ code: "G", name: "Grade", display_order: "1.5" }).success, false);
  assert.deepEqual(schemas.classCreate.parse({ academic_year_id: uuid, grade_level_id: uuid, name: " A ", capacity: "" }), {
    academic_year_id: uuid, grade_level_id: uuid, name: "A", capacity: null,
  });
  assert.equal(schemas.learners.safeParse({ admission_number: "A".repeat(101), first_name: "A", last_name: "B", date_of_birth: "" }).success, false);
  assert.equal(schemas.initial.safeParse({ class_id: uuid, starts_on: "2026-01-01", reason: " " }).success, false);
  assert.equal(schemas.transition.safeParse({ operation: "TRANSFER", effective_on: "2026-01-01", reason: "Move" }).success, false);
  assert.deepEqual(schemas.transition.parse({ operation: "COMPLETION", effective_on: "2026-12-01", reason: "Done", destination_class_id: "" }), {
    operation: "COMPLETION", effective_on: "2026-12-01", reason: "Done",
  });
});
