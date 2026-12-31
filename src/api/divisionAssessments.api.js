import client from "./client";
const root = "/assessments/division/papers";
const path = (id) => root + "/" + encodeURIComponent(id);
const single = (response) => response.data.data;
const list = (url, params) => client.get(url, { params }).then((response) => response.data);
const post = (id, action, body) => client.post(path(id) + "/" + action, body).then(single);
export const divisionPapers = {
  list: (params) => list(root, params),
  get: (id) => client.get(path(id)).then(single),
  history: (id, params) => list(path(id) + "/history", params),
  save: (id, expected_revision, entries) => post(id, "batch", { expected_revision, entries }),
  submit: (id, expected_revision) => post(id, "submit", { expected_revision }),
  reopen: (id, expected_revision, reason) => post(id, "reopen", { expected_revision, reason }),
};
