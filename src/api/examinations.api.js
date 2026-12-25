import client from "./client.js";

const encode = (value) => encodeURIComponent(value);
const get = (path, params) => client.get(path, { params }).then((response) => response.data);
const post = (path, body = {}) => client.post(path, body).then((response) => response.data);
const patch = (path, body) => client.patch(path, body).then((response) => response.data);

const examination = (id) => `/examinations/${encode(id)}`;
const classScope = (id, classId) => `${examination(id)}/classes/${encode(classId)}`;
const subjectScope = (id, classId, subjectId) =>
  `${classScope(id, classId)}/subjects/${encode(subjectId)}`;

export const examinationsApi = {
  list: (params) => get("/examinations", params),
  get: (id) => get(examination(id)),
  create: (body) => post("/examinations", body),
  update: (id, body) => patch(examination(id), body),
  setClearance: (id, policy) => patch(`${examination(id)}/clearance`, { policy }),
  activate: (id) => post(`${examination(id)}/activate`),
  close: (id) => post(`${examination(id)}/close`),

  classes: (id, params) => get(`${examination(id)}/classes`, params),
  addClass: (id, classId) => post(`${examination(id)}/classes`, { class_id: classId }),
  removeClass: (id, classId) =>
    client.delete(`${examination(id)}/classes/${encode(classId)}`).then((response) => response.data),

  subjects: (id, classId, params) => get(classScope(id, classId) + "/subjects", params),
  addSubject: (id, classId, allocationId) =>
    post(classScope(id, classId) + "/subjects", { class_subject_allocation_id: allocationId }),
  papers: (id, classId, subjectId, params) =>
    get(subjectScope(id, classId, subjectId) + "/papers", params),
  createPaper: (id, classId, subjectId, body) =>
    post(subjectScope(id, classId, subjectId) + "/papers", body),
  updatePaper: (id, classId, subjectId, paperId, body) =>
    patch(`${subjectScope(id, classId, subjectId)}/papers/${encode(paperId)}`, body),

  weights: (id, params) => get(`${examination(id)}/weights`, params),
  weightScheme: (id, schemeId) => get(`${examination(id)}/weights/${encode(schemeId)}`),
  createWeightScheme: (id, body) => post(`${examination(id)}/weights`, body),

  rosters: (id, classId, params) =>
    get(`${classScope(id, classId)}/rosters`, params),
  initializeRoster: (id, classId) =>
    post(`${classScope(id, classId)}/rosters/initialize`),
  correctRoster: (id, classId, rosterId, body) =>
    patch(`${classScope(id, classId)}/rosters/${encode(rosterId)}`, body),
};
