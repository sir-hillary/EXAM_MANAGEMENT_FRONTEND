import test from "node:test";
import assert from "node:assert/strict";
import client from "../src/api/client.js";
import { examinationsApi } from "../src/api/examinations.api.js";
import { examinationSchemas } from "../src/features/examinations/examinationSchemas.js";

test("examination API uses mounted routes and canonical request bodies", async () => {
  const adapter = client.defaults.adapter;
  const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => "test-token" } });
  const requests = [];
  client.defaults.adapter = async (config) => {
    requests.push(config);
    return { data: { data: [] }, status: 200, statusText: "OK", headers: {}, config };
  };
  try {
    await examinationsApi.list({ page: 2, limit: 20, status: "DRAFT", term_id: "term-id" });
    await examinationsApi.get("exam-id");
    await examinationsApi.create({ term_id: "term-id", academic_year_id: "year-id", title: "Midterm" });
    await examinationsApi.update("exam-id", { title: "Updated" });
    await examinationsApi.activate("exam-id");
    await examinationsApi.close("exam-id");
    await examinationsApi.classes("exam-id", { page: 1, limit: 20 });
    await examinationsApi.addClass("exam-id", "class-id");
    await examinationsApi.removeClass("exam-id", "class-id");
    await examinationsApi.subjects("exam-id", "class-id", { page: 1, limit: 20 });
    await examinationsApi.addSubject("exam-id", "class-id", "offering-id");
    await examinationsApi.papers("exam-id", "class-id", "exam-subject-id", { page: 1, limit: 20 });
    await examinationsApi.createPaper("exam-id", "class-id", "exam-subject-id", { paper_code: "P1" });
    await examinationsApi.updatePaper("exam-id", "class-id", "exam-subject-id", "paper-id", { title: "Written" });
    await examinationsApi.weights("exam-id", { page: 1, limit: 20 });
    await examinationsApi.weightScheme("exam-id", "scheme id");
    await examinationsApi.createWeightScheme("exam-id", { term_id: "term-id" });
    await examinationsApi.rosters("exam-id", "class-id", { page: 1, limit: 20 });
    await examinationsApi.initializeRoster("exam-id", "class-id");
    await examinationsApi.correctRoster("exam-id", "class-id", "roster-id", { reason: "Correction" });
    assert.deepEqual(requests.map(({ method, url }) => [method, url]), [
      ["get", "/examinations"], ["get", "/examinations/exam-id"],
      ["post", "/examinations"], ["patch", "/examinations/exam-id"],
      ["post", "/examinations/exam-id/activate"], ["post", "/examinations/exam-id/close"],
      ["get", "/examinations/exam-id/classes"], ["post", "/examinations/exam-id/classes"],
      ["delete", "/examinations/exam-id/classes/class-id"],
      ["get", "/examinations/exam-id/classes/class-id/subjects"],
      ["post", "/examinations/exam-id/classes/class-id/subjects"],
      ["get", "/examinations/exam-id/classes/class-id/subjects/exam-subject-id/papers"],
      ["post", "/examinations/exam-id/classes/class-id/subjects/exam-subject-id/papers"],
      ["patch", "/examinations/exam-id/classes/class-id/subjects/exam-subject-id/papers/paper-id"],
      ["get", "/examinations/exam-id/weights"], ["get", "/examinations/exam-id/weights/scheme%20id"], ["post", "/examinations/exam-id/weights"],
      ["get", "/examinations/exam-id/classes/class-id/rosters"],
      ["post", "/examinations/exam-id/classes/class-id/rosters/initialize"],
      ["patch", "/examinations/exam-id/classes/class-id/rosters/roster-id"],
    ]);
    assert.equal(requests[0].headers.Authorization, undefined);
    assert.equal(requests[0].withCredentials, true);
    assert.equal(requests[0].headers["X-EMS-Client"], "browser");
    assert.deepEqual(requests[0].params, { page: 2, limit: 20, status: "DRAFT", term_id: "term-id" });
    assert.deepEqual(JSON.parse(requests[7].data), { class_id: "class-id" });
    assert.deepEqual(JSON.parse(requests[10].data), { class_subject_allocation_id: "offering-id" });
    assert.deepEqual(JSON.parse(requests[19].data), { reason: "Correction" });
  } finally {
    client.defaults.adapter = adapter;
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else delete globalThis.localStorage;
  }
});

test("examination schemas enforce backend date, paper, weight, and correction rules", () => {
  const yearId = "c9d46a09-1624-4ba2-832e-9058181458b3";
  const termId = "11111111-1624-4ba2-832e-9058181458b3";
  const periodA = "22222222-1624-4ba2-832e-9058181458b3";
  const periodB = "33333333-1624-4ba2-832e-9058181458b3";
  assert.equal(examinationSchemas.create.safeParse({
    academic_year_id: yearId, term_id: termId, title: "Exam", starts_on: "2026-02-30", ends_on: null,
  }).success, false);
  assert.equal(examinationSchemas.create.safeParse({
    academic_year_id: yearId, term_id: termId, title: "Exam", starts_on: "2026-06-02", ends_on: "2026-06-01",
  }).success, false);
  assert.equal(examinationSchemas.paper.safeParse({
    paper_code: "P1", title: "Paper", maximum_marks: "0", display_order: "1",
  }).success, false);
  assert.equal(examinationSchemas.paper.parse({
    paper_code: " p1 ", title: "Paper", maximum_marks: "100", display_order: "",
  }).paper_code, "P1");
  const scheme = {
    term_id: termId, class_subject_allocation_id: yearId, effective_from: "2030-01-01",
    allocations: [
      { examination_subject_id: periodA, weight_percentage: "40" },
      { examination_subject_id: periodB, weight_percentage: "60" },
    ],
  };
  assert.equal(examinationSchemas.weightScheme.safeParse(scheme).success, true);
  assert.equal(examinationSchemas.weightScheme.safeParse({ ...scheme, allocations: [{ ...scheme.allocations[0], weight_percentage: 40 }] }).success, false);
  assert.equal(examinationSchemas.weightScheme.safeParse({
    ...scheme, allocations: [scheme.allocations[0], { ...scheme.allocations[0], weight_percentage: 60 }],
  }).success, false);
  assert.equal(examinationSchemas.rosterCorrection.safeParse({ reason: "Fix" }).success, false);
  assert.equal(examinationSchemas.rosterCorrection.safeParse({ learner_id: yearId, reason: " " }).success, false);
});
