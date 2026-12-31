import client from "./client";
const base = "/examinations/division";
const unwrap = (response) => response.data.data;
export const divisionExams = {
  activate: (id) => client.post(base + "/" + encodeURIComponent(id) + "/activate", {}).then(unwrap),
  list: (params) => client.get(base, { params }).then((response) => response.data),
  get: (id) => client.get(base + "/" + encodeURIComponent(id)).then(unwrap),
  preview: (body) => client.post(base + "/preview", body).then(unwrap),
  create: (body) => client.post(base, body).then(unwrap),
};
