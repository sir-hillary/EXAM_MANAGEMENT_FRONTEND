import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { configurationApi as api } from "../../api/configuration.api";
import { brandingKey, publicLogo } from "../../schoolConfig";

function Logo({ data, save, busy }) {
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  const [remove, setRemove] = useState(false);
  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview]);
  const src = file ? preview : publicLogo(data.logo_url);
  return (
    <section className="settings-box space-y-4">
      <h2>Public school logo</h2>
      <div className="flex items-center gap-4">
        {src && (
          <img
            src={src}
            alt={file ? "Logo preview" : "Current school logo"}
            className="size-20 shrink-0 rounded-xl border object-contain p-1"
          />
        )}
        <p className="text-sm">
          Shown on the sign-in page. Choose a non-interlaced RGB or RGBA PNG up to 512 × 512 pixels and 512
          KiB.
        </p>
      </div>
      <input
        type="file"
        aria-label="Choose public logo"
        className="w-full text-sm file:mr-3 file:rounded-xl file:bg-teal-50 file:p-3 file:text-teal-900"
        accept="image/png"
        disabled={busy}
        onChange={(e) => {
          const next = e.target.files[0];
          const invalid = next && (next.type !== "image/png" || !next.size || next.size > 524288);
          setError(invalid ? "Choose a PNG up to 512 KiB." : "");
          setRemove(false);
          setPreview(next && !invalid ? URL.createObjectURL(next) : "");
          setFile(invalid ? null : next);
        }}
      />
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {file && (
          <button
            className="btn-primary"
            disabled={busy}
            onClick={() => save(() => api.logo(file, data.school.revision))}
          >
            Publish logo
          </button>
        )}
        {!file &&
          src &&
          (remove ? (
            <>
              <button
                className="btn-primary"
                disabled={busy}
                onClick={() => save(() => api.removeLogo(data.school.revision))}
              >
                Confirm removal
              </button>
              <button className="btn-secondary" onClick={() => setRemove(false)}>
                Cancel
              </button>
            </>
          ) : (
            <button className="btn-secondary" onClick={() => setRemove(true)}>
              Remove logo
            </button>
          ))}
      </div>
    </section>
  );
}

function Payments({ data, save, busy }) {
  const { choice, environment, enabled, server_configured } = data.mpesa;
  const [mode, setMode] = useState(choice?.mode || "");
  const [number, setNumber] = useState(choice?.number || "");
  const off = mode === "DISABLED";
  return (
    <section className="settings-box space-y-4">
      <h2>Prepare fee collection</h2>
      <p className="rounded-xl bg-slate-100 p-3">
        M-Pesa · {enabled ? "Enabled" : "Not enabled"} ·{" "}
        {server_configured ? environment : "Server setup required"}
      </p>
      <p className="text-sm">
        Match your school’s registered merchant. Credentials stay on the server. This check does not contact
        Daraja.
      </p>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!mode || busy || (!off && !server_configured)) return;
          save(() =>
            api.merchant({
              expected_revision: data.school.revision,
              choice: off ? { mode } : { mode, number, environment },
            }),
          );
        }}
      >
        <label className="block">
          Collection method
          <select
            className="input-field"
            required
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setNumber("");
            }}
          >
            <option value="">Choose a method</option>
            <option value="PAYBILL">Paybill</option>
            <option value="TILL">Buy Goods · Till</option>
            <option value="DISABLED">Disable new requests</option>
          </select>
        </label>
        {!off && mode && (
          <label className="block">
            {mode === "TILL" ? "Till" : "Paybill"} number
            <input
              className="input-field"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              required
              inputMode="numeric"
              pattern="[0-9]{5,10}"
              maxLength={10}
              placeholder="5–10 digits"
            />
          </label>
        )}
        {off && <p>Existing checkouts can still be reconciled.</p>}
        <button className="btn-primary" disabled={busy || !mode || (!off && !server_configured)}>
          Save M-Pesa settings
        </button>
      </form>
      <div className="flex gap-3">
        <Link className="btn-secondary" to="/settings/fee-plans">
          Fee plans
        </Link>
        <Link className="btn-secondary" to="/finance">
          Finance
        </Link>
      </div>
    </section>
  );
}

const labels = {
  identity: ["School identity", 1],
  active_admin: ["Administrator", 1],
  profile: ["School profile", 0],
  localization: ["Region and currency", 0],
  active_year: ["Academic year", 2],
  active_term: ["Term dates", 2],
  merchant: ["Payment configuration", 3],
};
function Review({ data, save, busy, go, settings }) {
  const [selected, setSelected] = useState(data.term?.id);
  const term = data.active_terms.find((t) => t.id === selected);
  const checks = Object.entries(data.checks);
  const passed = checks.filter(([, ok]) => ok).length;
  return (
    <section className="settings-box space-y-4">
      <h2>
        {data.completed && data.ready ? "Setup completed" : data.ready ? "Ready to complete" : "Setup needs attention"}
      </h2>
      <p>
        {passed} of {checks.length} checks passed · {settings.sections.localization?.currency}
      </p>
      {data.completed && <p className="text-sm">{data.ready ? "Review launch readiness for academic, admissions and finance checks." : "Setup was completed earlier. Some checks now need attention."}</p>}
      {data.checks.merchant === false && <p className="text-sm text-amber-900">M-Pesa is optional. Review the merchant configuration and any incompatible open checkouts.</p>}
      <progress
        className="w-full accent-teal-700"
        aria-label="Readiness"
        value={passed}
        max={checks.length}
      />
      <div className="grid gap-2 sm:grid-cols-2">
        {checks.map(([key, ok]) => (
          <button
            className={
              "flex min-h-12 items-center justify-between gap-2 rounded-xl p-3 text-left text-sm " +
              (ok ? "bg-teal-50 text-teal-900" : "bg-amber-50 text-amber-950")
            }
            key={key}
            onClick={() => go(labels[key]?.[1] ?? 0)}
          >
            {labels[key]?.[0] ?? key}
            <strong>{ok ? "✓" : "Review →"}</strong>
          </button>
        ))}
      </div>
      {data.year && (
        <p>
          {data.year.name} · {data.year.starts_on} – {data.year.ends_on}
        </p>
      )}
      {data.active_terms.length > 1 && (
        <label>
          Active term
          <select className="input-field" value={selected} onChange={(e) => setSelected(e.target.value)}>
            {data.active_terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {term && (
        <p>
          {term.name} · {term.starts_on} – {term.ends_on}
        </p>
      )}
      {data.ready && !data.completed && term && (
        <form
          key={term.id}
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save(() =>
              api.complete({
                expected_revision: data.school.revision,
                expected_settings_revision: data.settings_revision,
                year_id: data.year.id,
                term_id: term.id,
                starts_on: term.starts_on,
                ends_on: term.ends_on,
              }),
            );
          }}
        >
          <label className="flex items-center gap-3">
            <input type="checkbox" required className="size-5" />I confirm the term dates and school settings.
          </label>
          <button className="btn-primary" disabled={busy}>
            Complete school setup
          </button>
        </form>
      )}
    </section>
  );
}

export default function SetupPanel({ scope, step, settings, go }) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: [...scope, "onboarding"],
    queryFn: api.onboarding,
    retry: false,
    refetchOnMount: "always",
  });
  const action = useMutation({
    mutationFn: (operation) => operation(),
    retry: false,
    onSuccess: async () => {
      await Promise.all([scope, brandingKey].map((queryKey) => client.invalidateQueries({ queryKey })));
    },
  });
  const { data } = query;
  const refresh = () => {
    action.reset();
    client.invalidateQueries({ queryKey: scope });
  };
  if (query.isError || action.error?.status === 409 || (data && settings.revision !== data.settings_revision))
    return (
      <div role="alert">
        <p>{action.error?.message || "Setup details need refreshing."}</p>
        <button className="btn-secondary" onClick={refresh}>
          Reload setup
        </button>
      </div>
    );
  if (!data) return <p role="status">Checking setup…</p>;
  const Panel = step === "profile" ? Logo : step === "payments" ? Payments : Review;
  return (
    <>
      {action.isPending && <p role="status">Saving changes…</p>}
      {action.isSuccess && <p role="status">Changes saved.</p>}
      {action.error && <p role="alert">{action.error.message}</p>}
      {step !== "review" && !["SETUP", "READY", "ACTIVE"].includes(data.school?.status) ? (
        <button className="btn-secondary" onClick={() => go(1)}>
          Review school identity first
        </button>
      ) : (
        <Panel
          key={JSON.stringify([data.school?.revision, data.settings_revision, data.active_terms])}
          {...{ data, settings, go }}
          save={action.mutate}
          busy={action.isPending || query.isFetching}
        />
      )}
    </>
  );
}
