import client from "./client";
const root = (id) => "/results/division/" + encodeURIComponent(id);
const unwrap = (response) => response.data.data;
export const divisionResults = {
  readiness: (id) => client.get(root(id) + "/readiness").then(unwrap),
  calculate: (id, token) => client.post(root(id) + "/calculate", { source_token: token }).then(unwrap),
  current: (id) => client.get(root(id) + "/current").then(unwrap),
  versions: (id, page) =>
    client.get(root(id) + "/versions", { params: { page, limit: 8 } }).then((r) => r.data),
  version: (id, version) => client.get(root(id) + "/versions/" + encodeURIComponent(version)).then(unwrap),
};
