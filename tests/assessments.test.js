import test from "node:test";
import assert from "node:assert/strict";
import client from "../src/api/client.js";
import { assessmentsApi } from "../src/api/assessments.api.js";
import { assessmentDraftSchema, reopenPaperSchema } from "../src/features/assessments/assessmentSchemas.js";

test("assessment API uses mounted routes, exact query filters and payloads", async () => {
  const adapter = client.defaults.adapter;
  const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => "test-token" },
  });
  const requests = [];
  client.defaults.adapter = async (config) => {
    requests.push(config);
    return { data: { data: [] }, status: 200, statusText: "OK", headers: {}, config };
  };
  try {
    await assessmentsApi.assignedPapers({ page: 2, limit: 50 });
    await assessmentsApi.schoolPapers({
      page: 2, limit: 100, examinationId: "exam", classId: "class", status: "REOPENED",
    });
    await assessmentsApi.roster("exam", "class", "exam-subject", "paper", { page: 3, limit: 100 });
    await assessmentsApi.saveDraft("exam", "class", "exam-subject", "paper", "learner", {
      assessment_outcome: "ASSESSED", marks_obtained: 81.5, reason: null,
    });
    await assessmentsApi.saveBatch("exam", "class", "exam-subject", "paper", {
      entries: [{ learner_id: "learner", assessment_outcome: "ABSENT", marks_obtained: 0, reason: null }],
    });
    await assessmentsApi.submitPaper("exam", "class", "exam-subject", "paper");
    await assessmentsApi.reopenPaper("exam", "class", "paper", { reason: "Verified correction" });
    await assessmentsApi.status("exam", "class", "paper");
    await assessmentsApi.submissionHistory("exam", "class", "paper");
    await assessmentsApi.assessmentHistory("exam", "class", "paper", "learner", { page: 1, limit: 100 });

    assert.deepEqual(requests.map(({ method, url }) => [method, url]), [
      ["get", "/assessments/assigned-papers"],
      ["get", "/assessments"],
      ["get", "/assessments/examinations/exam/classes/class/subjects/exam-subject/papers/paper/roster"],
      ["post", "/assessments/examinations/exam/classes/class/subjects/exam-subject/papers/paper/learners/learner"],
      ["post", "/assessments/examinations/exam/classes/class/subjects/exam-subject/papers/paper/batch"],
      ["post", "/assessments/examinations/exam/classes/class/subjects/exam-subject/papers/paper/submit"],
      ["post", "/assessments/examinations/exam/classes/class/papers/paper/reopen"],
      ["get", "/assessments/examinations/exam/classes/class/papers/paper/status"],
      ["get", "/assessments/examinations/exam/classes/class/papers/paper/history"],
      ["get", "/assessments/examinations/exam/classes/class/papers/paper/learners/learner/history"],
    ]);
    assert.deepEqual(requests[0].params, { page: 2, limit: 50 });
    assert.deepEqual(requests[1].params, {
      page: 2, limit: 100, examinationId: "exam", classId: "class", status: "REOPENED",
    });
    assert.deepEqual(requests[2].params, { page: 3, limit: 100 });
    assert.equal(requests[0].headers.Authorization, undefined);
    assert.equal(requests[0].withCredentials, true);
    assert.equal(requests[0].headers["X-EMS-Client"], "browser");
    assert.deepEqual(JSON.parse(requests[3].data), {
      assessment_outcome: "ASSESSED", marks_obtained: 81.5, reason: null,
    });
    assert.deepEqual(JSON.parse(requests[4].data), {
      entries: [{ learner_id: "learner", assessment_outcome: "ABSENT", marks_obtained: 0, reason: null }],
    });
    assert.deepEqual(JSON.parse(requests[6].data), { reason: "Verified correction" });
  } finally {
    client.defaults.adapter = adapter;
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else delete globalThis.localStorage;
  }
});

test("assessment validation matches supported outcomes and configured paper maximum", () => {
  const validate = (draft) => assessmentDraftSchema(100).safeParse(draft);
  assert.deepEqual(validate({
    assessment_outcome: "ASSESSED", marks_obtained: "81.25", reason: "",
  }).data, {
    assessment_outcome: "ASSESSED", marks_obtained: 81.25, reason: null,
  });
  assert.equal(validate({ assessment_outcome: "ASSESSED", marks_obtained: "", reason: "" }).success, false);
  assert.equal(validate({ assessment_outcome: "ASSESSED", marks_obtained: "-1", reason: "" }).success, false);
  assert.equal(validate({ assessment_outcome: "ASSESSED", marks_obtained: "100.01", reason: "" }).success, false);
  assert.deepEqual(validate({
    assessment_outcome: "ABSENT", marks_obtained: "0", reason: "",
  }).data, {
    assessment_outcome: "ABSENT", marks_obtained: 0, reason: null,
  });
  assert.equal(validate({ assessment_outcome: "ABSENT", marks_obtained: "1", reason: "" }).success, false);
  assert.equal(validate({ assessment_outcome: "NOT_ASSESSED", marks_obtained: "0", reason: "Exempt" }).success, false);
  assert.equal(validate({ assessment_outcome: "NOT_ASSESSED", marks_obtained: "", reason: " " }).success, false);
  assert.deepEqual(validate({
    assessment_outcome: "NOT_ASSESSED", marks_obtained: "", reason: "Approved exemption",
  }).data, {
    assessment_outcome: "NOT_ASSESSED", marks_obtained: null, reason: "Approved exemption",
  });
  assert.equal(validate({ assessment_outcome: "INCOMPLETE", marks_obtained: "80", reason: "" }).success, false);
  assert.deepEqual(validate({
    assessment_outcome: "INCOMPLETE", marks_obtained: "40.5", reason: "Practical outstanding",
  }).data, {
    assessment_outcome: "INCOMPLETE", marks_obtained: 40.5, reason: "Practical outstanding",
  });
  assert.deepEqual(reopenPaperSchema.parse({ reason: "  Correction approved  " }), { reason: "Correction approved" });
  assert.equal(reopenPaperSchema.safeParse({ reason: " " }).success, false);
});
