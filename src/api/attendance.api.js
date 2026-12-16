import apiClient from "./client.js";

export const cleanAttendanceParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== "" && value !== undefined && value !== null),
  );

export const attendanceApi = {
  listClasses: (params = {}) =>
    apiClient.get("/attendance/classes", { params: cleanAttendanceParams(params) }).then((response) => response.data),
  listClassLearners: (classId, params = {}) =>
    apiClient
      .get(`/attendance/classes/${encodeURIComponent(classId)}/learners`, { params: cleanAttendanceParams(params) })
      .then((response) => response.data),
  createRegister: (payload) =>
    apiClient.post("/attendance/registers", payload).then((response) => response.data),
  listRegisters: (params = {}) =>
    apiClient.get("/attendance/registers", { params: cleanAttendanceParams(params) }).then((response) => response.data),
  getRegister: (registerId) =>
    apiClient.get(`/attendance/registers/${encodeURIComponent(registerId)}`).then((response) => response.data),
  updateRecords: (registerId, payload) =>
    apiClient
      .put(`/attendance/registers/${encodeURIComponent(registerId)}/records`, payload)
      .then((response) => response.data),
  submitRegister: (registerId) =>
    apiClient
      .post(`/attendance/registers/${encodeURIComponent(registerId)}/submit`)
      .then((response) => response.data),
  reopenRegister: (registerId, payload) =>
    apiClient
      .post(`/attendance/registers/${encodeURIComponent(registerId)}/reopen`, payload)
      .then((response) => response.data),
  myRecords: (params = {}) =>
    apiClient.get("/attendance/learners/me", { params: cleanAttendanceParams(params) }).then((response) => response.data),
  learnerRecords: (learnerId, params = {}) =>
    apiClient
      .get(`/attendance/learners/${encodeURIComponent(learnerId)}`, { params: cleanAttendanceParams(params) })
      .then((response) => response.data),
  guardianLearnerRecords: (params = {}) =>
    apiClient.get("/attendance/guardians/me/learners", { params: cleanAttendanceParams(params) }).then((response) => response.data),
};
