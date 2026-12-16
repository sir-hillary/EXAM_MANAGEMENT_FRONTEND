import client from "./client.js";

const get = (url, params) =>
  client.get(url, { params }).then((response) => response.data);
const post = (url, body = {}) =>
  client.post(url, body).then((response) => response.data);
const patch = (url, body) =>
  client.patch(url, body).then((response) => response.data);

export const academicApi = {
  years: (params) => get("/academic/years", params),
  year: (id) => get(`/academic/years/${id}`),
  createYear: (body) => post("/academic/years", body),
  updateYear: (id, body) => patch(`/academic/years/${id}`, body),
  yearAction: (id, action) => post(`/academic/years/${id}/${action}`),
  terms: (yearId, params) => get(`/academic/years/${yearId}/terms`, params),
  term: (id) => get(`/academic/terms/${id}`),
  createTerm: (yearId, body) => post(`/academic/years/${yearId}/terms`, body),
  updateTerm: (id, body) => patch(`/academic/terms/${id}`, body),
  termAction: (id, action) => post(`/academic/terms/${id}/${action}`),
  divisions: (params) => get("/academic/divisions", params),
  division: (id) => get(`/academic/divisions/${id}`),
  createDivision: (body) => post("/academic/divisions", body),
  updateDivision: (id, body) => patch(`/academic/divisions/${id}`, body),
  grades: (divisionId, params) =>
    get(`/academic/divisions/${divisionId}/grades`, params),
  grade: (id) => get(`/academic/grades/${id}`),
  createGrade: (divisionId, body) =>
    post(`/academic/divisions/${divisionId}/grades`, body),
  updateGrade: (id, body) => patch(`/academic/grades/${id}`, body),
  classes: (params) => get("/academic/classes", params),
  class: (id) => get(`/academic/classes/${id}`),
  createClass: (body) => post("/academic/classes", body),
  updateClass: (id, body) => patch(`/academic/classes/${id}`, body),
  classLearners: (id, params) =>
    get(`/academic/classes/${id}/learners`, params),
  learners: (params) => get("/academic/learners", params),
  learner: (id) => get(`/academic/learners/${id}`),
  createLearner: (body) => post("/academic/learners", body),
  updateLearner: (id, body) => patch(`/academic/learners/${id}`, body),
  deactivateLearner: (id) => post(`/academic/learners/${id}/deactivate`),
  placements: (id, params) =>
    get(`/academic/learners/${id}/placements`, params),
  placeLearner: (id, body) => post(`/academic/learners/${id}/placements`, body),
  transitionPlacement: (id, body) =>
    post(`/academic/learners/${id}/placements/transitions`, body),
};

export const learnerAccountsApi = {
  learner: (id) => get(`/identity/learners/${id}`),
  action: (id, action, reason) =>
    post(`/identity/learners/${id}/account/${action}`, { reason }),
};
