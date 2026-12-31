import { palette, useSchoolName } from "../../schoolConfig";
import { useQuery } from "@tanstack/react-query";
import { configurationApi } from "../../api/configuration.api";

export function Field({ data, set, name, label, type = "text", choices, ...props }) {
  const Tag = choices ? "select" : type === "textarea" ? "textarea" : "input";
  return (
    <label className="block min-w-0 text-sm font-medium">
      {label}
      <Tag
        {...props}
        type={Tag === "input" ? type : undefined}
        className="mt-1 block w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2.5 text-base font-normal"
        value={data[name] ?? ""}
        onChange={({ target }) =>
          set({
            ...data,
            [name]: type === "number" && target.value !== "" ? target.valueAsNumber : target.value,
          })
        }
      >
        {choices?.map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </Tag>
    </label>
  );
}

export function Rows({ rows, set, title, limit, min = 0, blank, children }) {
  return (
    <div className="space-y-3">
      {rows.map((row, i) => (
        <fieldset
          key={i}
          className="grid min-w-0 gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-2"
        >
          <legend>
            {title} {i + 1}
          </legend>
          {children(row, (next) => set(rows.map((r, j) => (i === j ? next : r))))}
          <button
            type="button"
            className="min-h-11 text-red-700 disabled:opacity-40"
            disabled={rows.length <= min}
            onClick={() => set(rows.filter((_, j) => j !== i))}
          >
            Remove {title.toLowerCase()} {i + 1}
          </button>
        </fieldset>
      ))}
      {rows.length < limit && (
        <button
          className="min-h-11 font-semibold text-teal-800"
          type="button"
          onClick={() => set([...rows, blank])}
        >
          + Add {title.toLowerCase()}
        </button>
      )}
    </div>
  );
}

function Academics({ data, set, scope }) {
  const scales = useQuery({ queryKey: [...scope, "scales"], queryFn: configurationApi.scales });
  const { curricula, grading_scale_ids: ids = {} } = data;
  return (
    <>
      <fieldset>
        <legend>Enabled curricula</legend>
        {["CBC", "8-4-4"].map((c) => (
          <label key={c} className="inline-flex min-h-11 items-center gap-2 pr-5">
            <input
              type="checkbox"
              checked={curricula.includes(c)}
              disabled={curricula.length === 1 && curricula.includes(c)}
              onChange={(e) => {
                const next = e.target.checked ? [...curricula, c] : curricula.filter((x) => x !== c);
                const links = { ...ids };
                delete links[c];
                set({
                  ...data,
                  curricula: next,
                  default_curriculum: next.includes(data.default_curriculum)
                    ? data.default_curriculum
                    : next[0],
                  grading_scale_ids: links,
                });
              }}
            />
            {c}
          </label>
        ))}
      </fieldset>
      <Field
        data={data}
        set={set}
        name="default_curriculum"
        label="Default curriculum"
        choices={curricula.map((c) => [c, c])}
      />
      {scales.isError ? (
        <button type="button" onClick={() => scales.refetch()}>
          Retry grading scales
        </button>
      ) : scales.isLoading ? (
        <p>Loading scales…</p>
      ) : (
        curricula.map((c) => (
          <Field
            key={c}
            data={ids}
            set={(next) => set({ ...data, grading_scale_ids: next })}
            name={c}
            label={c + " grading scale"}
            choices={[
              ["", "No scale selected"],
              ...(ids[c] && !scales.data.some((s) => s.id === ids[c])
                ? [[ids[c], "Unavailable version"]]
                : []),
              ...scales.data.map((s) => [s.id, s.name + " · v" + s.version]),
            ]}
          />
        ))
      )}
      <Field
        data={data}
        set={set}
        label="Promotion policy"
        name="promotion_policy"
        type="textarea"
        maxLength={1500}
      />
    </>
  );
}

function BrandColors({ data, set }) {
  const name = useSchoolName();
  const { surface, highlight } = palette(data);
  return (
    <>
      <div className="rounded-xl border-b-4 p-5 wrap-anywhere"
        style={{ backgroundColor: surface, borderColor: data.accent_color }}>
        <span className="text-xs uppercase tracking-widest" style={{ color: highlight }}>School portal</span>
        <p className="mt-1 text-lg font-bold text-white">{name}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {["primary_color", "accent_color"].map((key, i) => (
          <label key={key} className="font-medium">
            {i ? "Accent color" : "Primary color"}
            <input type="color" className="my-1 block h-12 w-full cursor-pointer" value={data[key]}
              onChange={(event) => set({ ...data, [key]: event.target.value.toUpperCase() })} />
            <span className="font-mono text-xs">{data[key]}</span>
          </label>
        ))}
      </div>
      <p>Surfaces and lettering adapt for readability. Division report colors stay unchanged.</p>
    </>
  );
}

export default function ConfigurationFields({ section, data, set, scope }) {
  const field = (name, label, maxLength, required = false, type = "text") => (
    <Field {...{ data, set, name, label, maxLength, required, type }} />
  );
  const asset = (
    <p className="text-sm text-slate-600">
      Use a stored file key such as school/crest.png. Supports PNG, JPEG and WebP.
    </p>
  );
  switch (section) {
    case "branding":
      return <BrandColors data={data} set={set} />;
    case "profile":
      return (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <p className="sm:col-span-2">Your school name and motto appear publicly on the sign-in page. The logo key stays private.</p>
            {field("name", "School name", 150, true)}
            {field("motto", "Motto", 250)}
            {field("registration_number", "Registration number", 60)}
            {field("knec_code", "KNEC code", 32)}
            {field("phone", "Phone", 32, false, "tel")}
            {field("email", "Email", 254, false, "email")}
            {field("address", "Address", 300)}
            {field("logo_key", "Logo key", 180)}
          </div>
          {asset}
        </>
      );
    case "localization":
      return (
        <>
          {field("timezone", "Time zone", 80, true)}
          {field("currency", "Currency code", 3, true)}
          {field("locale", "Locale", 40, true)}
          <p>Fee ledgers remain in KES.</p>
        </>
      );
    case "academics":
      return <Academics {...{ data, set, scope }} />;
    case "examinations":
      return (
        <>
          <Field
            data={data}
            set={set}
            name="fee_clearance_policy"
            label="Fee clearance for new exams"
            choices={[
              ["NONE", "No clearance"],
              ["SCHOOL", "School fees"],
              ["EXAM", "Exam fees"],
              ["BOTH", "Both fees"],
            ]}
          />
          {field("policy", "Examination policy", 1500, false, "textarea")}
          <p>Existing examination rules stay unchanged.</p>
        </>
      );
    case "admission_registration":
      return (
        <>
          <Field
            data={data}
            set={set}
            name="workflow"
            label="Admission route"
            choices={[
              ["FORMAL", "Staged applications only"],
              ["DIRECT", "Direct registration only"],
              ["BOTH", "Both routes"],
            ]}
          />
          <p className="rounded-xl bg-teal-50 p-3 text-teal-950">
            {data.workflow === "FORMAL"
              ? "Assess each applicant, make an offer and record acceptance before enrollment."
              : data.workflow === "DIRECT"
                ? "Only administrators can register new students. New staged applications will close."
                : "Accept staged applications and allow administrators to register students directly."}{" "}
            Existing applications can still progress.
          </p>
          <Field
            data={data}
            set={set}
            name="initial_payment"
            label="Initial admission payment"
            choices={[
              ["REQUIRED", "Require the plan deposit"],
              ["OPTIONAL", "Allow an optional payment"],
              ["NONE", "Collect after enrollment"],
            ]}
          />
          <p>
            {data.initial_payment === "REQUIRED"
              ? "Verified receipts must cover the plan deposit before confirmation."
              : data.initial_payment === "OPTIONAL"
                ? "Enroll without a deposit or record a verified partial or full payment."
                : "New admission receipts are disabled. Collect payments against the student invoice."}
          </p>
          <p>
            Changes apply to pending admissions too. Existing credits remain on the invoice. The full term fee
            and exam clearance rules stay unchanged.
          </p>
        </>
      );
    case "admission_intake":
      return (
        <>
          <Field
            data={data}
            set={set}
            name="residence"
            label="Residence for new applicants"
            choices={[
              ["BOTH", "Day and boarding"],
              ["DAY", "Day only"],
              ["BOARDING", "Boarding only"],
            ]}
          />
          <Field
            data={data}
            set={set}
            name="default_balance"
            label="Automatic class placement"
            choices={[
              ["SIZE", "Smallest class"],
              ["GENDER", "Balance gender in equal-size classes"],
              ["MARKS", "Balance by entry marks"],
            ]}
          />
          <p className="rounded-xl bg-teal-50 p-3 text-teal-950">
            One eligible class is assigned automatically. Streams are optional. The default applies to
            admissions, existing students and promotions. Manual placement still checks capacity and subjects.
          </p>
          <label className="flex min-h-11 items-center gap-3 font-medium">
            <input
              type="checkbox"
              className="size-5 accent-teal-700"
              checked={data.allow_officer_intake}
              onChange={(e) => set({ ...data, allow_officer_intake: e.target.checked })}
            />
            Enable admissions officer intake
          </label>
          <p>
            Staff need an active admissions officer grant to search and create guardian contacts and submit
            staged applications. Administrators retain contact edits, payment verification and enrollment
            approval.
          </p>
        </>
      );
    case "admissions":
      return (
        <>
          <Field
            data={data}
            set={set}
            name="prefix"
            label="Prefix"
            required
            pattern="[A-Z][A-Z0-9_\-]{0,18}[_\-]"
            maxLength={20}
          />
          <Field
            data={data}
            set={set}
            name="minimum_digits"
            label="Minimum digits"
            type="number"
            min={1}
            max={12}
            required
          />
          <p>
            Use uppercase letters and end with a dash or underscore. Example for new admissions ·{" "}
            {data.prefix}
            {"1".padStart(Math.min(12, data.minimum_digits), "0")}
          </p>
        </>
      );
    case "schedule":
      return (
        <>
          <fieldset>
            <legend>Working days</legend>
            <div className="flex flex-wrap gap-1">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day, i) => {
                const active = data.working_days.includes(i + 1);
                return (
                  <button
                    type="button"
                    key={day}
                    aria-pressed={active}
                    disabled={active && data.working_days.length === 1}
                    className={
                      "min-h-11 rounded-lg px-3 " + (active ? "bg-teal-800 text-white" : "bg-slate-100")
                    }
                    onClick={() =>
                      set({
                        ...data,
                        working_days: active
                          ? data.working_days.filter((d) => d !== i + 1)
                          : [...data.working_days, i + 1].sort(),
                      })
                    }
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <p>Enter periods in order without overlaps. Existing timetables stay unchanged.</p>
          <Rows
            title="Period"
            rows={data.periods}
            set={(periods) => set({ ...data, periods })}
            blank={{ period: (data.periods.at(-1)?.period || 0) + 1 }}
            limit={100}
          >
            {(row, update) => (
              <>
                <Field
                  data={row}
                  set={update}
                  name="period"
                  label="Number"
                  type="number"
                  required
                  min={1}
                  max={100}
                />
                <Field data={row} set={update} name="label" label="Label" maxLength={60} />
                <Field data={row} set={update} name="start_time" label="Start" type="time" required />
                <Field data={row} set={update} name="end_time" label="End" type="time" required />
              </>
            )}
          </Rows>
        </>
      );
    case "report_card":
      return (
        <>
          {field("heading", "Heading", 160, true)}
          {field("footer", "Footer", 500, false, "textarea")}
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={!!data.show_motto}
              onChange={(e) => set({ ...data, show_motto: e.target.checked })}
            />
            Show motto
          </label>
          {asset}
          <Rows
            title="Signatory"
            rows={data.signatories}
            set={(signatories) => set({ ...data, signatories })}
            blank={{}}
            limit={5}
          >
            {(row, update) => (
              <>
                <Field data={row} set={update} name="title" label="Title" maxLength={80} required />
                <Field data={row} set={update} name="name" label="Name" maxLength={120} required />
                <Field data={row} set={update} name="signature_key" label="Signature key" maxLength={180} />
              </>
            )}
          </Rows>
        </>
      );
  }
}
