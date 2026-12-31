import client from "./client";
import { teachingApi } from "./teaching.api";

export async function listHR(resource, params = {}) {
  const { data } = await client.get("/hr/" + resource, { params });
  return data;
}

// Staff, department and teacher selectors must include later pages.
export async function hrOptions(resource, params = {}) {
  const result = [];
  for (let page = 1; ; page++) {
    const query = { ...params, page, limit: 100 };
    const { data, meta } =
      resource === "teachers" ? await teachingApi.teachers(query) : await listHR(resource, query);
    result.push(...data);
    if (!data.length || page >= meta.total_pages) return result;
  }
}
export async function saveHR({ action, row }, body) {
  const path = "/hr/staff/" + row?.staff_id;
  const request = {
    add: () => client.post("/hr/staff", body),
    edit: () => client.patch("/hr/staff/" + row.id, body),
    department: () =>
      row ? client.patch("/hr/departments/" + row.id, body) : client.post("/hr/departments", body),
    employ: () => client.post("/hr/staff/" + body.staff_id + "/employment", withoutStaff(body)),
    end: () => client.post(path + "/employment/" + row.id + "/end", body),
    attendance: () => client.put("/hr/staff/" + body.staff_id + "/attendance", withoutStaff(body)),
    leave: () => client.post("/hr/staff/" + body.staff_id + "/leave", withoutStaff(body)),
    decision: () => client.post(path + "/leave/" + row.id + "/decision", body),
  };
  return (await request[action]()).data.data;
}
function withoutStaff(body) {
  const payload = { ...body };
  delete payload.staff_id;
  return payload;
}
