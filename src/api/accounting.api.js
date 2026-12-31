import client from "./client";
import { hrOptions } from "./hr.api";
const root = "/accounting/";
export async function readAccounting(path, params) {
  const response = await client.get(root + path, { params });
  return params?.page ? response.data : response.data.data;
}

export async function directory(resource) {
  if (resource === "departments") return hrOptions(resource);
  const rows = [];
  for (let page = 1; ; page++) {
    const { data, meta } = await readAccounting(resource, { page, limit: 100 });
    rows.push(...data);
    if (!data.length || page >= meta.total_pages) return rows;
  }
}

export async function writeAccounting({ path, edit, body }) {
  const response = edit ? await client.patch(root + path, body) : await client.post(root + path, body);
  return response.data.data;
}
