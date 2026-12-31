import client from "./client";
import { academicApi } from "./academic.api";
import { teachingApi } from "./teaching.api";
import { listHR } from "./hr.api";

const base = (account) => "/access/accounts/" + encodeURIComponent(account) + "/grants";
const unwrap = (response) => response.data.data;
export const accessApi = {
  status: id => client.get("/access/staff/" + encodeURIComponent(id) + "/status").then(unwrap),
  review: (id, body) => client.post("/access/staff/" + encodeURIComponent(id) + "/review", body).then(unwrap),
  loginEmail: id => client.get("/access/accounts/" + encodeURIComponent(id) + "/login-email").then(unwrap),
  replaceEmail: (id, body) => client.post("/access/accounts/" + encodeURIComponent(id) + "/login-email", body).then(unwrap),
  me: signal => client.get("/access/me", { signal, timeout: 12000 }).then(unwrap),
  roles: () => client.get("/access/roles").then(unwrap),
  history: (account, page) => client.get(base(account), { params: { page, limit: 10 } }).then(unwrap),
  grant: (account, body) => client.post(base(account), body).then(unwrap),
  revoke: (account, id, reason) =>
    client.post(base(account) + "/" + encodeURIComponent(id) + "/revoke", { reason }).then(unwrap),
};

export async function scopeOptions(scope) {
  const fetchPage = {
    division: academicApi.divisions,
    class: academicApi.classes,
    allocation: teachingApi.offerings,
    department: (params) => listHR("departments", params),
  }[scope];
  const rows = [];
  for (let page = 1; ; page++) {
    const { data, meta } = await fetchPage({ page, limit: 100 });
    rows.push(
      ...data.map((row) => ({
        id: row.id,
        active: row.is_active,
        label: [row.academic_year_code, row.class_name, row.name, row.subject_name]
          .filter(Boolean)
          .join(" · "),
      })),
    );
    if (!data.length || page >= meta.total_pages) return rows;
  }
}
