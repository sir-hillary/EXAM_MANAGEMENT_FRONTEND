import { examinationsApi } from "./examinations.api.js";
import client from "./client.js";
import { academicApi } from "./academic.api.js";
import { teachingApi } from "./teaching.api.js";
import { schedulingApi } from "./scheduling.api.js";

export async function school(path, data, method = "post") {
  const url = "/school/" + path;
  const response = data === undefined ? await client.get(url) : await client[method](url, data);
  return response.data.data;
}

// School lists are bare arrays inside data. Academic, Identity and Teaching use pagination metadata.
async function pages(load) {
  const all = [];
  for (let page = 1; ; page++) {
    const { data, meta } = await load({ page, limit: 100 });
    all.push(...data);
    if (meta?.total_pages != null ? page >= meta.total_pages : data.length < 100) return all;
  }
}
export function catalog(kind, parent) {
  switch (kind) {
    case "learnerSearch":
      return academicApi.learners(parent);
    case "plans":
      return pages(async ({ page, limit }) => ({ data: await school(`plans?page=${page}&limit=${limit}`) }));
    case "term":
      return academicApi.term(parent).then((body) => body.data);
    case "activeExams":
      return pages((params) => examinationsApi.list({ ...params, status: "ACTIVE" }));
    case "subjects":
      return pages(teachingApi.subjects);
    case "teacherClasses":
      return pages(schedulingApi.classes);
    case "guardian":
      return client
        .get("/identity/guardians/" + encodeURIComponent(parent))
        .then((response) => response.data.data);
    case "guardians":
      return client.get("/identity/guardians", { params: parent }).then((response) => response.data);
    case "grades":
    case "terms":
    case "classLearners":
      return pages((params) => academicApi[kind](parent, params));
    default:
      return pages(academicApi[kind]);
  }
}
export const kes = (value) =>
  new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES" }).format(value / 100);
export function cents(value) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) throw Error("Use up to two decimal places.");
  const [whole, fraction = ""] = value.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (amount < 1 || amount > 2147483647) throw Error("Enter a positive amount up to KES 21,474,836.47.");
  return amount;
}

export async function uploadDocument(id, kind, file) {
  if (!file?.size || file.size > 10 * 1024 * 1024) throw Error("Choose a non-empty file up to 10 MB.");
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const checksum = btoa(String.fromCharCode(...new Uint8Array(digest)));
  const signed = await school(`students/${id}/documents/upload`, {
    kind,
    media_type: file.type,
    size: file.size,
    checksum,
  });
  // Never send the application's Authorization header to the storage provider.
  const url = new URL(signed.url);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".amazonaws.com"))
    throw Error("Invalid private storage link.");
  const headers = new Headers(signed.headers);
  headers.delete("content-length");
  const result = await fetch(signed.url, {
    method: "PUT",
    headers,
    body: file,
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
  });
  if (!result.ok) throw Error("Storage rejected the upload. Request a new link and retry.");
}
