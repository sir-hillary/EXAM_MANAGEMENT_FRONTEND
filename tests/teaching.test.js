import test from "node:test";
import assert from "node:assert/strict";
import client from "../src/api/client.js";
import { teachingApi } from "../src/api/teaching.api.js";
import { teachingSchemas } from "../src/features/teaching/teachingSchemas.js";

test("teaching API uses the authenticated canonical routes and request contracts", async () => {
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
    await teachingApi.teachers({ page: 2, limit: 20, search: "Ada", is_active: "true" });
    await teachingApi.teacher("teacher-id");
    await teachingApi.createTeacher({ first_name: "Ada", last_name: "Lovelace" });
    await teachingApi.updateTeacher("teacher-id", { is_active: true });
    await teachingApi.deactivateTeacher("teacher-id");
    await teachingApi.teacherAssignments("teacher-id", { page: 2, limit: 20 });
    await teachingApi.subjects({ search: "math" });
    await teachingApi.subject("subject-id");
    await teachingApi.createSubject({ code: "MATH", name: "Mathematics" });
    await teachingApi.updateSubject("subject-id", { name: "Maths" });
    await teachingApi.deactivateSubject("subject-id");
    await teachingApi.offerings({ academic_year_id: "year-id", class_id: "class-id" });
    await teachingApi.offering("offering-id");
    await teachingApi.createOffering({ academic_year_id: "year-id", class_id: "class-id", subject_id: "subject-id" });
    await teachingApi.updateOffering("offering-id", { is_active: false });
    await teachingApi.deactivateOffering("offering-id");
    await teachingApi.offeringAssignments("offering-id", { page: 1, limit: 20 });
    await teachingApi.createAssignment("offering-id", { teacher_id: "teacher-id", starts_on: "2026-01-01", reason: "Approved" });
    await teachingApi.endAssignment("offering-id", "assignment-id", { ends_on: "2026-06-30", reason: "Change" });
    await teachingApi.replaceAssignment("offering-id", "assignment-id", { teacher_id: "teacher-id", effective_on: "2026-07-01", reason: "Change" });

    assert.deepEqual(requests.map(({ method, url }) => [method, url]), [
      ["get", "/teaching/teachers"], ["get", "/teaching/teachers/teacher-id"],
      ["post", "/teaching/teachers"], ["patch", "/teaching/teachers/teacher-id"],
      ["post", "/teaching/teachers/teacher-id/deactivate"],
      ["get", "/teaching/teachers/teacher-id/assignments"],
      ["get", "/teaching/subjects"], ["get", "/teaching/subjects/subject-id"],
      ["post", "/teaching/subjects"], ["patch", "/teaching/subjects/subject-id"],
      ["post", "/teaching/subjects/subject-id/deactivate"],
      ["get", "/teaching/offerings"], ["get", "/teaching/offerings/offering-id"],
      ["post", "/teaching/offerings"], ["patch", "/teaching/offerings/offering-id"],
      ["post", "/teaching/offerings/offering-id/deactivate"],
      ["get", "/teaching/offerings/offering-id/assignments"],
      ["post", "/teaching/offerings/offering-id/assignments"],
      ["post", "/teaching/offerings/offering-id/assignments/assignment-id/end"],
      ["post", "/teaching/offerings/offering-id/assignments/assignment-id/replace"],
    ]);
    assert.equal(requests[0].headers.Authorization, undefined);
    assert.equal(requests[0].withCredentials, true);
    assert.equal(requests[0].headers["X-EMS-Client"], "browser");
    assert.deepEqual(requests[0].params, { page: 2, limit: 20, search: "Ada", is_active: "true" });
    assert.deepEqual(JSON.parse(requests[18].data), { ends_on: "2026-06-30", reason: "Change" });
    assert.deepEqual(JSON.parse(requests[19].data), { teacher_id: "teacher-id", effective_on: "2026-07-01", reason: "Change" });
  } finally {
    client.defaults.adapter = adapter;
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else delete globalThis.localStorage;
  }
});

test("teaching forms match backend validation and normalize subject and employee codes", () => {
  const uuid = "c9d46a09-1624-4ba2-832e-9058181458b3";
  assert.deepEqual(teachingSchemas.teacher.parse({
    first_name: " Ada ", last_name: "Lovelace", employee_number: " emp-1 ",
    email: "", user_account_id: "",
  }), {
    first_name: "Ada", last_name: "Lovelace", employee_number: "EMP-1",
    email: null, user_account_id: null,
  });
  assert.equal(teachingSchemas.teacher.safeParse({ first_name: "A".repeat(101), last_name: "B" }).success, false);
  assert.equal(teachingSchemas.teacher.safeParse({ first_name: "A", last_name: "B", user_account_id: "not-a-uuid" }).success, false);
  assert.deepEqual(teachingSchemas.subject.parse({ code: " math ", name: " Mathematics " }), { code: "MATH", name: "Mathematics" });
  assert.equal(teachingSchemas.subject.safeParse({ code: " ", name: "Math" }).success, false);
  assert.deepEqual(teachingSchemas.offering.parse({ academic_year_id: uuid, class_id: uuid, subject_id: uuid }), {
    academic_year_id: uuid, class_id: uuid, subject_id: uuid,
  });
  assert.equal(teachingSchemas.assignment.safeParse({ teacher_id: uuid, starts_on: "2026-02-30", reason: "Approved" }).success, false);
  assert.equal(teachingSchemas.replaceAssignment.safeParse({ teacher_id: uuid, effective_on: "2026-01-01", reason: " " }).success, false);
});
