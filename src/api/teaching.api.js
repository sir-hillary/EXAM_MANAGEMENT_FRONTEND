import client from "./client.js";

const get = (path, params) =>
  client.get(path, { params }).then((response) => response.data);
const post = (path, body = {}) =>
  client.post(path, body).then((response) => response.data);
const patch = (path, body) =>
  client.patch(path, body).then((response) => response.data);

export const teachingApi = {
  teachers: (params) => get("/teaching/teachers", params),
  teacher: (id) => get(`/teaching/teachers/${encodeURIComponent(id)}`),
  createTeacher: (body) => post("/teaching/teachers", body),
  updateTeacher: (id, body) =>
    patch(`/teaching/teachers/${encodeURIComponent(id)}`, body),
  deactivateTeacher: (id) =>
    post(`/teaching/teachers/${encodeURIComponent(id)}/deactivate`),
  teacherAssignments: (id, params) =>
    get(`/teaching/teachers/${encodeURIComponent(id)}/assignments`, params),

  subjects: (params) => get("/teaching/subjects", params),
  subject: (id) => get(`/teaching/subjects/${encodeURIComponent(id)}`),
  createSubject: (body) => post("/teaching/subjects", body),
  updateSubject: (id, body) =>
    patch(`/teaching/subjects/${encodeURIComponent(id)}`, body),
  deactivateSubject: (id) =>
    post(`/teaching/subjects/${encodeURIComponent(id)}/deactivate`),

  offerings: (params) => get("/teaching/offerings", params),
  offering: (id) => get(`/teaching/offerings/${encodeURIComponent(id)}`),
  createOffering: (body) => post("/teaching/offerings", body),
  updateOffering: (id, body) =>
    patch(`/teaching/offerings/${encodeURIComponent(id)}`, body),
  deactivateOffering: (id) =>
    post(`/teaching/offerings/${encodeURIComponent(id)}/deactivate`),
  offeringAssignments: (id, params) =>
    get(`/teaching/offerings/${encodeURIComponent(id)}/assignments`, params),
  createAssignment: (offeringId, body) =>
    post(
      `/teaching/offerings/${encodeURIComponent(offeringId)}/assignments`,
      body,
    ),
  endAssignment: (offeringId, assignmentId, body) =>
    post(
      `/teaching/offerings/${encodeURIComponent(offeringId)}/assignments/${encodeURIComponent(assignmentId)}/end`,
      body,
    ),
  replaceAssignment: (offeringId, assignmentId, body) =>
    post(
      `/teaching/offerings/${encodeURIComponent(offeringId)}/assignments/${encodeURIComponent(assignmentId)}/replace`,
      body,
    ),
};
