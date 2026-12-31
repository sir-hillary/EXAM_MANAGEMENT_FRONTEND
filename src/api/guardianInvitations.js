import client from "./client";
import { catalog } from "./school.api";

const base = "/auth/guardian-invitations";
export const rolloutStatus = async () => (await client.get(base)).data.data;
export const configureRollout = async (body) => (await client.put(base + "/rollout", body)).data.data;
const versionPattern = /^[a-f0-9]{64}$/;
export function revokeGuardian(id, version) {
  if (!versionPattern.test(version)) throw Error("Refresh the invitation before revoking.");
  return client.delete(base + "/" + encodeURIComponent(id), { params: { expected_version: version } });
}

export async function deliveryStatus(ids) {
  const data = (await client.post(base + "/status", { guardian_ids: ids })).data.data;
  if (
    !matches(data?.rows, ids) ||
    typeof data.revision !== "string" ||
    !["PAUSED", "PILOT", "OPEN"].includes(data.phase) ||
    typeof data.calendar_confirmed !== "boolean"
  )
    throw Error("Unable to verify invitation status.");
  // Only non-secret metadata belongs in the query cache.
  const rows = data.rows.map(({ guardian_id, invitation_version, expires_at, shareable }) => {
    const absent = invitation_version === null && expires_at === null && shareable === false;
    if (
      !absent &&
      (!versionPattern.test(invitation_version) ||
        typeof shareable !== "boolean" ||
        typeof expires_at !== "string" ||
        !Number.isFinite(Date.parse(expires_at)))
    )
      throw Error("Unable to verify invitation status.");
    return { guardian_id, invitation_version, expires_at, shareable };
  });
  return { revision: data.revision, phase: data.phase, calendar_confirmed: data.calendar_confirmed, rows };
}

function matches(rows, ids) {
  return (
    Array.isArray(rows) &&
    rows.length === ids.length &&
    ids.every((id) => rows.some((row) => row.guardian_id === id))
  );
}

export async function previewGuardians(contacts, state) {
  const guardian_ids = contacts.map((c) => c.id);
  const report = (await client.post(base + "/preview", { guardian_ids })).data.data;
  if (
    !matches(report?.rows, guardian_ids) ||
    report.phase !== state.phase ||
    report.term?.id !== state.term_id
  )
    throw Error("Rollout changed. Refresh and review the selection.");
  const ready =
    report.valid === true &&
    !!report.preview_hash &&
    report.rows.every((r) => !r.blocker && r.learners?.some((l) => l.active));
  if (ready) {
    // Preview binds profile versions but deliberately omits contact details.
    // Re-read the directory after preview so an old selection cannot direct a new link.
    for (let i = 0; i < contacts.length; i += 5) {
      await Promise.all(
        contacts.slice(i, i + 5).map(async (c) => {
          const fresh = await catalog("guardian", c.id);
          if (
            !fresh?.is_active ||
            fresh.account_id ||
            ["id", "first_name", "last_name", "phone", "email"].some((key) => fresh[key] !== c[key])
          )
            throw Error("A guardian contact changed. Remove and reselect that contact before continuing.");
        }),
      );
    }
  }
  return { guardian_ids, report, ready };
}

export async function issueGuardians(review, contacts) {
  const { guardian_ids, report } = review;
  const response = await client.post(base, {
    guardian_ids,
    preview_hash: report.preview_hash,
    contacts_verified: true,
    balances_verified: true,
    confirm: true,
  });
  const rows = response.data.data?.invitations;
  if (
    !matches(rows, guardian_ids) ||
    rows.some(
      (r) =>
        !versionPattern.test(r.invitation_version) ||
        !/^[\w-]{43}$/.test(r.token) ||
        !/^\d{8}$/.test(r.code) ||
        !Number.isFinite(Date.parse(r.expires_at)),
    )
  )
    throw Error("Unexpected invitation response");
  return rows.map((r) => {
    const contact = contacts.find((c) => c.id === r.guardian_id);
    const phone = contact.phone?.replace(/[ ()-]/g, "") || "";
    const mobile = /^0?[17]\d{8}$/.test(phone)
      ? "+254" + phone.slice(-9)
      : /^254[17]\d{8}$/.test(phone)
        ? "+" + phone
        : phone;
    const whatsapp_number = /^\+[1-9]\d{7,14}$/.test(mobile) && !/^\+[17]\d{8}$/.test(mobile) ? mobile : null;
    return { ...r, kind: "activate", guardian: true, whatsapp_number, email: contact.email };
  });
}
