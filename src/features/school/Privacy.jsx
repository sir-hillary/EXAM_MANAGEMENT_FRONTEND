import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { school, uploadDocument } from "../../api/school.api";
import { ErrorMessage } from "../academic/AcademicCommon";
import { Panel, Load, SaveForm, Field, Check } from "./Common";
import { useSchool } from "./useSchool";

export function Consents() {
  const links = useSchool("guardian/relationships"),
    apps = useSchool("guardian/applications"),
    notice = useSchool("guardian/consent-notices"),
    grants = useSchool("guardian/consents");
  const [selected, select] = useState("");
  const targets = [
    ...(links.data ?? []).map((x) => ({ ...x, scope: "relationships" })),
    ...(apps.data ?? []).filter((x) => !x.learner_id).map((x) => ({ ...x, scope: "applications" })),
  ];
  const target = targets.find((x) => x.id === selected);
  return (
    <Panel title="Guardian consent">
      {[links, apps, grants].map((q, i) => (
        <ErrorMessage key={i} error={q.error} />
      ))}
      <Load query={notice}>
        {(n) => (
          <>
            <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-950">
              Consent belongs to this login. After a login replacement, review each purpose and give fresh consent.
              A new grant does not reopen records protected by earlier consent.
            </p>
            <p>{n.withdrawal}</p>
            <Field
              label="Child or application"
              value={selected}
              onChange={(e) => select(e.target.value)}
              options={targets.map((t) => ({
                id: t.id,
                name:
                  t.first_name +
                  " " +
                  t.last_name +
                  " · " +
                  (t.stage || "Enrolled") +
                  " · " +
                  t.id.slice(0, 6),
              }))}
            />
            {!targets.length && links.isSuccess && apps.isSuccess && (
              <p>Submit an application or ask the school to verify your guardian relationship.</p>
            )}
            {target &&
              grants.isSuccess &&
              Object.entries(n.purposes).map(([purpose, text]) => {
                const history = grants.data.filter((g) =>
                  (target.scope === "relationships" ? g.relationship_id : g.admission_id) === selected &&
                  g.purpose === purpose,
                );
                const grant = history.find((g) => !g.withdrawn_at);
                const ended = history.filter((g) => g.withdrawn_at);
                return (
                  <div className="rounded-xl border border-slate-200 p-3 space-y-2" key={[selected, purpose, n.notice_version, grant?.id, ended[0]?.id].join("-")}>
                    <strong>
                      {purpose} · Notice {n.notice_version}
                    </strong>
                    <p className={grant ? "text-teal-800" : "text-slate-600"}>
                      {grant ? "Active consent" : ended.length ? "Consent ended" : "No consent given"}
                    </p>
                    <p>{text}</p>
                    {ended.length > 0 && (
                      <details className="text-sm text-slate-600">
                        <summary className="cursor-pointer py-2">Previous grants ({ended.length})</summary>
                        {ended.map((g) => (
                          <p key={g.id}>Notice {g.notice_version} · Granted {g.granted_at.slice(0, 10)} · Ended {g.withdrawn_at.slice(0, 10)}</p>
                        ))}
                      </details>
                    )}
                    {grant ? (
                      <SaveForm
                        label="Withdraw consent"
                        confirm={`Withdraw ${purpose} consent for ${target.first_name} ${target.last_name}?`}
                        submit={() => school("guardian/consents/" + grant.id + "/withdraw", {})}
                      >
                        <p>Granted {grant.granted_at.slice(0, 10)} · Notice {grant.notice_version}</p>
                      </SaveForm>
                    ) : (
                      <SaveForm
                        label="Give consent"
                        submit={() =>
                          school("guardian/" + target.scope + "/" + target.id + "/consents", {
                            purpose,
                            notice_version: n.notice_version,
                            agreed: true,
                          })
                        }
                      >
                        <Check
                          required
                          label={"I agree to this use for " + target.first_name + " " + target.last_name}
                        />
                      </SaveForm>
                    )}
                  </div>
                );
              })}
          </>
        )}
      </Load>
    </Panel>
  );
}
export function Documents({ id, docs, clinical = false }) {
  const download = useMutation({
    mutationFn: async (doc) => {
      const link = await school("students/" + id + "/documents/" + doc.id + "/download", {});
      const url = new URL(link.url);
      if (url.protocol !== "https:" || !url.hostname.endsWith(".amazonaws.com"))
        throw Error("Invalid private storage link.");
      const a = document.createElement("a");
      a.href = url.href;
      a.rel = "noreferrer noopener";
      a.target = "_blank";
      a.click();
    },
    gcTime: 0,
  });
  return (
    <div className="space-y-3">
      <h3 className="font-semibold">{clinical ? "Immunization cards" : "Private documents"}</h3>
      {docs.map((d) => (
        <button
          className="btn-secondary"
          disabled={download.isPending}
          key={d.id}
          onClick={() => download.mutate(d)}
        >
          Download {d.kind.replaceAll("_", " ")} · {d.created_at.slice(0, 10)}
        </button>
      ))}
      <ErrorMessage error={download.error} />
      <SaveForm
        label="Upload privately"
        after={(_, form) => form.reset()}
        submit={(v) => uploadDocument(id, clinical ? "IMMUNIZATION" : v.kind, v.file)}
      >
        {!clinical && (
          <Field
            name="kind"
            label="Document type"
            options={["PHOTO", "BIRTH_CERTIFICATE", "TRANSFER_LETTER"]}
          />
        )}
        <Field
          type="file"
          name="file"
          label="JPEG, PNG or PDF up to 10 MB"
          accept="image/png,image/jpeg,application/pdf"
        />
        <p>Photos require an image. Current guardian consent is required.</p>
      </SaveForm>
    </div>
  );
}
function ClinicalRecord({ id }) {
  const path = "students/" + id + "/health";
  const q = useSchool(path);
  const files = useSchool("students/" + id + "/immunizations", null, q.isSuccess || q.error?.status === 404);
  if (q.isPending) return <p>Checking clinical access…</p>;
  if (q.error && q.error.status !== 404) return <ErrorMessage error={q.error} />;
  return (
    <div className="space-y-4">
      <SaveForm
        label="Save medical record"
        submit={(v) =>
          school(
            path,
            { critical_alert: v.alert.trim() || null, clinical_notes: v.notes.trim() || null },
            "put",
          )
        }
      >
        <Field
          label="Critical alert visible to current teachers"
          name="alert"
          defaultValue={q.data?.critical_alert ?? ""}
          maxLength={250}
          optional
        />
        <label className="block">
          Confidential clinical notes
          <textarea
            className="input-field"
            rows={5}
            maxLength={8000}
            name="notes"
            defaultValue={q.data?.clinical_notes ?? ""}
          />
        </label>
      </SaveForm>
      {files.isSuccess ? (
        <Documents id={id} docs={files.data} clinical />
      ) : (
        <ErrorMessage error={files.error} />
      )}
    </div>
  );
}
export function Clinical({ id }) {
  const [open, set] = useState(false);
  return (
    <div className="space-y-4">
      <button className="btn-secondary" onClick={() => set(!open)}>
        {open ? "Close clinical record" : "Clinical access · nurse or principal"}
      </button>
      {open && <ClinicalRecord id={id} />}
    </div>
  );
}
