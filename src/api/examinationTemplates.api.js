import client from "./client.js";
const base = "/examinations/templates";
const root = (id) => base + "/" + encodeURIComponent(id);
const versions = (id) => root(id) + "/versions";
const versionPath = (id, version) => versions(id) + "/" + encodeURIComponent(version);
const single = (response) => response.data.data;
const list = (url, params) => client.get(url, { params }).then((r) => r.data);

export const templatesApi = {
  list: (division_id, page) => list(base, { division_id, page, limit: 9 }),
  create: (body) => client.post(base, body).then(single),
  latest: (id) => client.get(root(id)).then(single),
  history: (id, page) => list(versions(id), { page, limit: 10 }),
  revise: (id, body) => client.post(versions(id), body).then(single),
  version: (id, version) => client.get(versionPath(id, version)).then(single),
  preview: (id, version, body) => client.post(versionPath(id, version) + "/preview", body).then(single),
};

export async function allPages(loader, filters = {}) {
  const rows = [];
  for (let page = 1; ; page++) {
    const { data, meta } = await loader({ ...filters, page, limit: 100 });
    rows.push(...data);
    if (!data.length || page >= meta.total_pages) return rows;
  }
}
