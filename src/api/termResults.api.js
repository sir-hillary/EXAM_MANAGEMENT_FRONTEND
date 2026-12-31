import client from "./client";

const unwrap = (response) => response.data.data;

export function termResults(division, term) {
  const base = "/results/term/" + encodeURIComponent(division) + "/" + encodeURIComponent(term);
  return {
    plan: () => client.get(base + "/plan").then(unwrap),
    save: (body) => client.put(base + "/plan", body).then(unwrap),
    readiness: () => client.get(base + "/readiness").then(unwrap),
    calculate: (source_token) => client.post(base + "/calculate", { source_token }).then(unwrap),
    history: (plans, page) =>
      client.get(base + (plans ? "/plan/versions" : "/versions"), { params: { page, limit: 8 } })
        .then((response) => response.data),
    result: (version) => client.get(base + (version ? "/versions/" + version : "/current")).then(unwrap),
  };
}
