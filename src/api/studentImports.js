import client from "./client";
import { school } from "./school.api";

export async function downloadTemplate(kind, format) {
  return downloadSheet(kind + "/import",kind === "guardians" ? "guardians" : "students",format);
}

export async function downloadSheet(path, name, format) {
  const { data } = await client.get("/school/" + path + "/template", {
    params: { format },
    responseType: "blob",
  });
  if (!data?.size || data.type?.includes("json")) throw Error("Template unavailable. Try again.");
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = name + "." + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL?.(url), 1000);
}

export async function readSheet(file) {
  const format = file?.name.split(".").pop()?.toLowerCase();
  if (!file?.size || !/\.(csv|xlsx)$/i.test(file.name))
    throw Error("Choose a non-empty CSV or Excel (.xlsx) file.");
  if (file.size > 67500) throw Error("File exceeds 67,500 bytes. Split the records into smaller files.");
  const content = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error("Unable to read the selected file."));
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.readAsDataURL(file);
  });
  return { format, content };
}

export async function previewFile(kind, file, options) {
  const payload = { ...(await readSheet(file)), ...options };
  const report = await school(kind + "/import/preview", payload);
  if (!report?.summary || !Array.isArray(report.rows) || !Array.isArray(report.errors))
    throw Error("Preview unavailable. Try again.");
  return { payload, report };
}

// Group by the server's identity, never by a name or a masked contact.
export function guardianReviews(report) {
  const groups = new Map();
  const flagged = new Set(report?.summary.guardian_review_rows ?? []);
  for (const row of report?.rows ?? []) {
    if (
      !row.guardian_id &&
      !row.guardian_review_required &&
      row.guardian_action !== "REUSE" &&
      !flagged.has(row.row)
    )
      continue;
    const family = groups.get(row.guardian_id) ?? [];
    family.push(row);
    groups.set(row.guardian_id, family);
  }
  return groups;
}

const normalizeName = (name) =>
  typeof name === "string" ? name.trim().replace(/\s+/g, " ").toLowerCase() : "";

export function matchesGuardian(saved, family) {
  if (!normalizeName(saved?.guardian_name)) return false;
  return family.every(
    (row) =>
      normalizeName(row.guardian_name) === normalizeName(saved.guardian_name) &&
      (row.guardian_phone_masked || row.guardian_email_masked) &&
      (!row.guardian_phone_masked || row.guardian_phone_masked === saved.guardian_phone_masked) &&
      (!row.guardian_email_masked || row.guardian_email_masked === saved.guardian_email_masked),
  );
}
