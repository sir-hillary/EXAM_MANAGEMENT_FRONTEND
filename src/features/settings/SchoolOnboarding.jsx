import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import SetupPanel from "./SetupPanel";
import { School, IdCard, CalendarDays, Wallet, ClipboardCheck } from "lucide-react";

import { useConfiguration } from "./useConfiguration";
import { EditSection } from "./SchoolConfiguration";
import SchoolIdentity from "./SchoolIdentity";
import { RecordList } from "../academic/AcademicAdmin";

const steps = [
  ["profile", "Profile", School],
  ["identity", "Identity", IdCard],
  ["calendar", "Calendar", CalendarDays],
  ["payments", "Payments", Wallet],
  ["review", "Review", ClipboardCheck],
];

function Profile({ snapshot, scope }) {
  const [edit, setEdit] = useState(null);
  const { profile, localization, branding } = snapshot.sections;
  return (
    <section className="grid gap-3 sm:grid-cols-3">
      {[
        [
          "profile",
          "School profile",
          profile?.name || "Add your school name",
          profile?.logo_key || "Optional private logo key",
        ],
        ["branding", "School colors", branding?.primary_color || "Default colors", branding?.accent_color],
        [
          "localization",
          "Region and currency",
          localization?.currency || "Choose currency",
          localization?.timezone,
        ],
      ].map(([key, title, value, hint]) => (
        <article className="settings-box flex flex-col gap-3 wrap-anywhere" key={key}>
          <h2>{title}</h2>
          <p>{value}</p>
          <p className="text-sm text-slate-600">{hint}</p>
          <button className="btn-secondary mt-auto" onClick={() => setEdit({ key, snapshot })}>
            Edit {title.toLowerCase()}
          </button>
        </article>
      ))}
      {edit && (
        <EditSection snapshot={edit.snapshot} section={edit.key} scope={scope} close={() => setEdit(null)} />
      )}
    </section>
  );
}

function Calendar() {
  const [kind, setKind] = useState("years");
  const [message, setMessage] = useState("");
  return (
    <section className="management-home space-y-4">
      <p>
        Start with an academic year. Select it under Terms to add dates. Open a record to review or activate
        it.
      </p>
      <div className="flex gap-2">
        {["years", "terms"].map((key) => (
          <button
            key={key}
            aria-pressed={kind === key}
            className={kind === key ? "btn-primary" : "btn-secondary"}
            onClick={() => {
              setKind(key);
              setMessage("");
            }}
          >
            {key === "years" ? "Years" : "Terms"}
          </button>
        ))}
      </div>
      {message && <p role="status">{message}</p>}
      <RecordList key={kind} kind={kind} onSaved={setMessage} />
    </section>
  );
}

export default function SchoolOnboarding() {
  const { query, key, enabled } = useConfiguration();
  const [params, setParams] = useSearchParams();
  const index = Math.max(
    0,
    steps.findIndex(([id]) => id === params.get("step")),
  );
  const [step, label] = steps[index];
  const go = (i) => setParams({ step: steps[i][0] }, { replace: true });
  if (!enabled) return null;
  if (query.isError)
    return (
      <button className="btn-secondary" onClick={() => query.refetch()}>
        Retry school setup
      </button>
    );
  if (query.isPending) return <p role="status">Loading school setup…</p>;
  return (
    <div className="settings-home mx-auto max-w-5xl space-y-5">
      <header className="settings-banner">
        <p>
          School setup · Step {index + 1} of {steps.length}
        </p>
        <h1 className="wrap-anywhere">Welcome to {query.data.sections.profile?.name || "your school"}</h1>
        <p className="mt-3 text-sm">Save changes in each form. You can revisit any step.</p>
      </header>
      <nav
        aria-label="School setup steps"
        className="grid grid-cols-5 gap-1 rounded-2xl bg-white p-1 shadow-sm"
      >
        {steps.map(([id, title, Icon], i) => (
          <button
            key={id}
            aria-current={step === id ? "step" : undefined}
            className={
              "flex flex-col items-center rounded-xl py-3 text-[10px] font-semibold sm:text-sm " +
              (step === id ? "bg-teal-800 text-white" : "text-slate-700 hover:bg-teal-50")
            }
            onClick={() => go(i)}
          >
            <Icon size={19} aria-hidden="true" />
            {title}
          </button>
        ))}
      </nav>
      <h2 className="text-xl font-bold" aria-live="polite">
        {label}
      </h2>
      {step === "profile" && <Profile snapshot={query.data} scope={key} />}
      {step === "identity" && <SchoolIdentity scope={key} settings={query} />}
      {step === "calendar" && <Calendar />}
      {["profile", "payments", "review"].includes(step) && (
        <SetupPanel key={step} step={step} scope={key} settings={query.data} go={go} />
      )}
      {step === "review" && <Link className="btn-secondary inline-flex" to="/settings/readiness">View launch readiness</Link>}
      <footer className="flex flex-wrap items-center justify-between gap-2">
        {index > 0 ? (
          <button className="btn-secondary" onClick={() => go(index - 1)}>
            Back
          </button>
        ) : (
          <Link to="/settings">School settings</Link>
        )}
        {index < steps.length - 1 ? (
          <button className="btn-primary" onClick={() => go(index + 1)}>
            Next · {steps[index + 1][1]}
          </button>
        ) : (
          <Link className="btn-primary" to="/dashboard">
            Go to dashboard
          </Link>
        )}
      </footer>
    </div>
  );
}
