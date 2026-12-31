import { brandingKey, defaults } from "../../schoolConfig";
import SchoolIdentity from "./SchoolIdentity";
import DivisionExams from "./DivisionExams";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  School,
  Palette,
  Globe,
  BookOpen,
  ClipboardCheck,
  IdCard,
  UserRoundPlus,
  School2,
  CalendarDays,
  FileText,
  ChevronRight,
} from "lucide-react";
import toast from "react-hot-toast";
import Tabs from "../../components/ui/Tabs";
import Pagination from "../../components/ui/Pagination";
import { configurationApi } from "../../api/configuration.api";
import { useConfiguration } from "./useConfiguration";
import ConfigurationFields from "./ConfigurationFields";
import ConfigurationForm from "./ConfigurationForm";
import GradingScales from "./GradingScales";

const sections = {
  profile: ["School profile", School, {}, (v) => v.name, "Identity, contacts and logo"],
  branding: [
    "School colors", Palette,
    { primary_color: defaults.primary_color, accent_color: defaults.accent_color },
    (v) => v.primary_color + " · " + v.accent_color, "Preview login and navigation colors",
  ],
  localization: [
    "Regional preferences",
    Globe,
    { timezone: "Africa/Nairobi", currency: "KES", locale: "en-KE" },
    (v) => [v.timezone, v.currency, v.locale].join(" · "),
    "Time zone, currency and locale",
  ],
  academics: [
    "Academic policies",
    BookOpen,
    { curricula: ["CBC"], default_curriculum: "CBC" },
    (v) => v.default_curriculum + " default",
    "Curricula, grading and promotion",
  ],
  examinations: [
    "Examination defaults",
    ClipboardCheck,
    { fee_clearance_policy: "NONE" },
    (v) => "Clearance · " + v.fee_clearance_policy,
    "Clearance and exam policy",
  ],
  admission_registration: [
    "Admission policy",
    UserRoundPlus,
    { workflow: "FORMAL", initial_payment: "REQUIRED" },
    (v) =>
      ({ FORMAL: "Staged", DIRECT: "Direct", BOTH: "Both routes" })[v.workflow] +
      " · " +
      { REQUIRED: "Deposit required", OPTIONAL: "Optional deposit", NONE: "Pay later" }[v.initial_payment],
    "Staged applications · Deposit required",
  ],
  admission_intake: [
    "Enrollment configuration",
    School2,
    { residence: "BOTH", default_balance: "SIZE", allow_officer_intake: false },
    (v) =>
      ({ DAY: "Day", BOARDING: "Boarding", BOTH: "Day & boarding" })[v.residence] +
      " · " +
      { SIZE: "Smallest class", GENDER: "Gender balance", MARKS: "Entry marks" }[v.default_balance],
    "Day & boarding · Smallest class",
  ],
  admissions: [
    "Admission numbers",
    IdCard,
    { prefix: "ADM-", minimum_digits: 1 },
    (v) => v.prefix + "1".padStart(v.minimum_digits, "0"),
    "Prefix and number format",
  ],
  schedule: [
    "School week",
    CalendarDays,
    { working_days: [1, 2, 3, 4, 5], periods: [] },
    (v) => v.working_days.length + " days · " + v.periods.length + " periods",
    "Working days and lesson periods",
  ],
  report_card: [
    "Report cards",
    FileText,
    { signatories: [], show_motto: false },
    (v) => v.heading,
    "Heading, footer and signatories",
  ],
};
const tabs = [
  { key: "setup", label: "Configuration" },
  { key: "identity", label: "School identity" },
  { key: "division-exams", label: "Division exams" },
  { key: "grading", label: "Grading scales" },
  { key: "history", label: "Change history" },
];

function History({ scope }) {
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: [...scope, "history", page],
    queryFn: () => configurationApi.history(page),
  });
  if (history.isError) return <button onClick={() => history.refetch()}>Retry change history</button>;
  if (!history.data) return <p>Loading history…</p>;
  return (
    <div className="space-y-3">
      {!history.data.data.length && <p>No changes recorded.</p>}
      {history.data.data.map(({ id, metadata: m, occurred_at, actor_user_id, action }) => (
        <article key={id} className="settings-box wrap-anywhere">
          <h2>
            {action === "DIVISION_EXAM_CONFIGURED"
              ? "Division exams · " + m.level.replaceAll("_", " ") + " · v" + m.version
              : action === "GRADING_SCALE_CREATED"
                ? "Grading scale · v" + m.version
                : m.sections.map((k) => sections[k]?.[0] || k).join(", ") + " · revision " + m.revision}
          </h2>
          <p className="my-2">{m.reason}</p>
          <p className="text-xs text-slate-600">
            {new Date(occurred_at).toLocaleString()} · {actor_user_id || "Former account"}
          </p>
        </article>
      ))}
      <Pagination page={page} setPage={setPage} meta={history.data.meta} />
    </div>
  );
}

export function EditSection({ snapshot, section, close, scope }) {
  const client = useQueryClient();
  const current = snapshot.sections[section];
  const [data, set] = useState(current ?? sections[section][2]);
  const mutation = useMutation({
    mutationFn: ({ reason, value }) =>
      configurationApi.save({ expected_revision: snapshot.revision, changes: { [section]: value }, reason }),
    onSuccess: async (result) => {
      await client.cancelQueries({ queryKey: scope, exact: true });
      client.setQueryData(scope, result);
      await client.invalidateQueries({ queryKey: [...scope, "identity"] });
      if (section === "profile" || section === "branding") {
        await client.cancelQueries({ queryKey: brandingKey });
        await client.invalidateQueries({ queryKey: brandingKey });
      }
      client.invalidateQueries({ queryKey: [...scope, "history"] });
      if (section === "admission_intake" || section === "admission_registration") {
        client.invalidateQueries({
          queryKey: ["school"],
          predicate: (q) => String(q.queryKey[2]).startsWith("admissions/options"),
        });
      }
      toast.success("School settings saved");
      close();
    },
  });
  return (
    <ConfigurationForm
      title={sections[section][0]}
      canReset={!!current}
      {...{ data, close, mutation }}
      reload={() => {
        client.invalidateQueries({ queryKey: scope, exact: true });
        close();
      }}
    >
      <ConfigurationFields {...{ data, set, section, scope }} />
    </ConfigurationForm>
  );
}

function Setup({ scope, query }) {
  const [edit, setEdit] = useState(null);
  const snapshot = query.data;
  return (
    <>
      {query.isLoading ? (
        <p>Loading school settings…</p>
      ) : query.isError || !snapshot?.sections ? (
        <button onClick={() => query.refetch()}>Retry school settings</button>
      ) : (
        <>
          <p className="mb-3 text-sm text-slate-600">
            Revision {snapshot.revision} ·{" "}
            {snapshot.updated_at
              ? "Updated " + new Date(snapshot.updated_at).toLocaleString()
              : "Using system defaults"}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {Object.entries(sections).map(([key, [title, Icon, , summary, hint]]) => {
              const value = snapshot.sections[key];
              return (
                <button
                  key={key}
                  className="settings-box text-left hover:border-teal-600"
                  onClick={() => setEdit({ section: key, snapshot })}
                >
                  <span className="flex items-center gap-2 text-teal-800">
                    <Icon size={20} />
                    <span className="flex-1 font-semibold">{title}</span>
                    <ChevronRight size={17} />
                  </span>
                  <span className="mt-2 block truncate text-sm text-slate-600">
                    {value ? summary(value) : hint}
                  </span>
                  <span className="mt-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {value ? "Configured" : "Default"}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
      {edit && <EditSection {...edit} scope={scope} close={() => setEdit(null)} />}
    </>
  );
}

export default function SchoolConfiguration() {
  const { query, key, enabled } = useConfiguration();
  const [tab, setTab] = useState("setup");
  if (!enabled) return null;
  return (
    <section className="min-w-0 space-y-4">
      <Tabs tabs={tabs} active={tab} onChange={setTab} ariaLabel="School configuration" />
      <div role="tabpanel" aria-labelledby={"tab-" + tab}>
        {tab === "setup" ? (
          <Setup query={query} scope={key} />
        ) : tab === "identity" ? (
          <SchoolIdentity scope={key} settings={query} />
        ) : tab === "division-exams" ? (
          <DivisionExams scope={key} />
        ) : tab === "grading" ? (
          <GradingScales scope={key} />
        ) : (
          <History scope={key} />
        )}
      </div>
    </section>
  );
}
