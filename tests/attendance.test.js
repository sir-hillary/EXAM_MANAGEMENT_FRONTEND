import test from "node:test";
import assert from "node:assert/strict";
import client from "../src/api/client.js";
import { attendanceApi, cleanAttendanceParams } from "../src/api/attendance.api.js";
import { validateAttendanceRecords } from "../src/features/attendance/attendanceSchemas.js";

test("attendance record validation matches backend status requirements", () => {
  assert.equal(validateAttendanceRecords([{ learner_id: "learner-1", status: "PRESENT" }]), null);
  assert.equal(validateAttendanceRecords([{ learner_id: "learner-1", status: "EXCUSED", reason: "Medical appointment" }]), null);
  assert.match(
    validateAttendanceRecords([{ learner_id: "learner-1", status: "EXCUSED" }]),
    /Excused records require a reason/,
  );
  assert.match(
    validateAttendanceRecords([{ learner_id: "learner-1", status: "ABSENT" }]),
    /Absent records require a reason/,
  );
  assert.match(
    validateAttendanceRecords([{ learner_id: "learner-1", status: "LATE", reason: "Traffic" }]),
    /HH:mm or HH:mm:ss/,
  );
  assert.equal(
    validateAttendanceRecords([{
      learner_id: "learner-1",
      status: "LATE",
      reason: "Traffic",
      arrival_time: "08:15:30",
    }]),
    null,
  );
  assert.match(
    validateAttendanceRecords([{ learner_id: "learner-1", status: "PRESENT", arrival_time: "25:15" }]),
    /only allowed for late/,
  );
  assert.equal(validateAttendanceRecords([{ learner_id: "learner-1", status: "LATE", reason: "Transport", arrival_time: "23:59:59" }]), null);
  assert.match(validateAttendanceRecords([{ learner_id: "learner-1", status: "LATE", reason: "Transport", arrival_time: "24:00" }]), /HH:mm or HH:mm:ss/);
  assert.match(validateAttendanceRecords([{ learner_id: "learner-1", status: "ABSENT", reason: "x".repeat(501) }]), /between 1 and 500/);
});

test("attendance optional query parameters omit empty values", () => {
  assert.deepEqual(cleanAttendanceParams({ page: 1, limit: 20, date_from: "", date_to: undefined, status: "DRAFT" }), {
    page: 1, limit: 20, status: "DRAFT",
  });
});

test("attendance API uses the mounted routes, verbs, query parameters, and bodies", async () => {
  const adapter = client.defaults.adapter;
  const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => "test-token" } });
  const requests = [];
  client.defaults.adapter = async (config) => {
    requests.push(config);
    return { data: { data: [] }, status: 200, statusText: "OK", headers: {}, config };
  };
  try {
    await attendanceApi.createRegister({ class_id: "class-1", attendance_date: "2026-12-15" });
    await attendanceApi.listClasses({ page: 1, limit: 100, academic_year_id: "" });
    await attendanceApi.listClassLearners("class-1", { page: 1, limit: 100, attendance_date: "2026-12-15" });
    await attendanceApi.listRegisters({ page: 2, limit: 20, status: "DRAFT" });
    await attendanceApi.getRegister("register-1");
    await attendanceApi.updateRecords("register-1", { records: [{ learner_id: "learner-1", status: "PRESENT" }] });
    await attendanceApi.submitRegister("register-1");
    await attendanceApi.reopenRegister("register-1", { reason: "Correction" });
    await attendanceApi.myRecords({ page: 1, date_from: "2026-12-01" });
    await attendanceApi.learnerRecords("learner-1", { limit: 10 });
    await attendanceApi.guardianLearnerRecords({ date_to: "2026-12-15" });

    assert.deepEqual(requests.map(({ method, url }) => [method, url]), [
      ["post", "/attendance/registers"],
      ["get", "/attendance/classes"],
      ["get", "/attendance/classes/class-1/learners"],
      ["get", "/attendance/registers"],
      ["get", "/attendance/registers/register-1"],
      ["put", "/attendance/registers/register-1/records"],
      ["post", "/attendance/registers/register-1/submit"],
      ["post", "/attendance/registers/register-1/reopen"],
      ["get", "/attendance/learners/me"],
      ["get", "/attendance/learners/learner-1"],
      ["get", "/attendance/guardians/me/learners"],
    ]);
    assert.deepEqual(requests[1].params, { page: 1, limit: 100 });
    assert.deepEqual(requests[2].params, { page: 1, limit: 100, attendance_date: "2026-12-15" });
    assert.deepEqual(requests[3].params, { page: 2, limit: 20, status: "DRAFT" });
    assert.deepEqual(JSON.parse(requests[0].data), { class_id: "class-1", attendance_date: "2026-12-15" });
    assert.deepEqual(JSON.parse(requests[7].data), { reason: "Correction" });
  } finally {
    client.defaults.adapter = adapter;
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else delete globalThis.localStorage;
  }
});
