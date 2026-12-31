import { useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { configurationApi } from "../../api/configuration.api";
import ConfigurationForm from "./ConfigurationForm";
import { Field } from "./ConfigurationFields";

function IdentityEditor({ snapshot, close, reload, saved }) {
  const { school } = snapshot;
  const [data, set] = useState({ nemis_code: school?.nemis_code ?? "", slug: school?.slug ?? "" });
  const mutation = useMutation({
    retry: false,
    mutationFn: ({ reason, value }) => {
      const body = { reason, nemis_code: value.nemis_code ?? null };
      return school
        ? configurationApi.editIdentity({ ...body, expected_revision: school.revision })
        : configurationApi.adopt({ ...body, slug: value.slug, expected_settings_revision: snapshot.settings_revision });
    },
    onSuccess: saved,
  });
  return (
    <ConfigurationForm
      title={school ? "Update school NEMIS code" : "Register school identity"}
      submitLabel={school ? "Save code" : "Register identity"}
      {...{ data, close, reload, mutation }}
    >
      <p className="font-semibold wrap-anywhere">{snapshot.branding.name}</p>
      {!school && (
        <>
          <Field {...{ data, set }} name="slug" label="Permanent school slug" required
            pattern="[a-z0-9](([a-z0-9]|-){0,61}[a-z0-9])?" maxLength={63}
            placeholder="example-school" />
          <p>Use lowercase letters, numbers and internal hyphens. This identifier does not reserve a web address.</p>
          <label className="flex gap-2 rounded-xl bg-amber-50 p-3 text-amber-950">
            <input type="checkbox" required />
            I confirm this installation belongs to this school. The slug cannot be edited after registration.
          </label>
        </>
      )}
      <Field {...{ data, set }} name="nemis_code" label="School NEMIS code (optional)" maxLength={60} />
      {school?.nemis_code && <p>Clearing the field removes the saved code.</p>}
    </ConfigurationForm>
  );
}

export default function SchoolIdentity({ scope, settings }) {
  const client = useQueryClient();
  const [editing, setEditing] = useState(null);
  const queryKey = [...scope, "identity"];
  const query = useQuery({ queryKey, queryFn: configurationApi.identity, retry: false, gcTime: 0 });
  function reload() {
    setEditing(null);
    client.invalidateQueries({ queryKey: scope });
  }
  if (query.isLoading || settings.isLoading) return <p role="status">Loading school identity…</p>;
  const current = query.data;
  if (query.isError || settings.isError || !current?.branding || !current.settings_revision)
    return <button className="btn-secondary" onClick={reload}>Retry school identity</button>;
  const { school, branding } = current;
  const stale = settings.data?.revision !== current.settings_revision;
  return (
    <article className="settings-box space-y-4">
      <h2 className="wrap-anywhere">{branding.name}</h2>
      {school ? (
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[["School slug", school.slug], ["Installation", school.status], ["Country", school.country_code],
            ["NEMIS code", school.nemis_code || "Not recorded"]].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-slate-600">{label}</dt>
              <dd className="font-semibold wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>This installation has no registered identity. Registration keeps your current accounts and records.</p>
      )}
      {stale ? (
        <button className="btn-secondary" onClick={reload}>Settings changed. Reload school identity</button>
      ) : !school && !settings.data.sections.profile?.name ? (
        <p>Save a school name under Configuration → School profile before registering.</p>
      ) : (
        <button className="btn-primary" onClick={() => setEditing(current)}>
          {school ? "Edit NEMIS code" : "Register school identity"}
        </button>
      )}
      {editing && (
        <IdentityEditor snapshot={editing} close={() => setEditing(null)} reload={reload}
          saved={(result) => {
            client.setQueryData(queryKey, result);
            setEditing(null);
            toast.success("School identity saved");
          }} />
      )}
    </article>
  );
}
