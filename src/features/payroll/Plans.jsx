import { useState } from "react";
import { payrollApi } from "../../api/payroll.api";
import { decimal, minor, kes, usePayroll } from "./model";
import { Amount, List, Person, Result, Write } from "./Common";

function Rows({ label, rows, change, blank, children }) {
  return (
    <div className="space-y-2">
      {rows.map((row, i) => (
        <fieldset
          key={i}
          className="grid min-w-0 gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2"
        >
          <legend>
            {label} {i + 1}
          </legend>
          {children(row, (next) => change(rows.map((r, j) => (j === i ? next : r))))}
          <button
            type="button"
            className="text-red-800"
            onClick={() => change(rows.filter((_, j) => i !== j))}
          >
            Remove {label.toLowerCase()}
          </button>
        </fieldset>
      ))}
      {rows.length < 30 && (
        <button type="button" className="btn-secondary" onClick={() => change([...rows, blank])}>
          Add {label.toLowerCase()}
        </button>
      )}
    </div>
  );
}
const rate = (r) => ({ mode: r?.mode || "FIXED", value: decimal(r?.amount ?? r?.bps) });
function payload({ mode, value }) {
  if (mode === "MANUAL") return { mode };
  return { mode, [mode === "FIXED" ? "amount" : "bps"]: minor(value) };
}
function Rate({ rule, change, manual = false }) {
  const percent = rule.mode === "GROSS_BPS";
  return (
    <>
      <label>
        Calculation
        <select value={rule.mode} onChange={(e) => change({ mode: e.target.value, value: "" })}>
          <option value="FIXED">Fixed amount</option>
          <option value="GROSS_BPS">Percentage of gross</option>
          {manual && <option value="MANUAL">Manual per employee</option>}
        </select>
      </label>
      {rule.mode !== "MANUAL" && (
        <Amount
          label={percent ? "Rate (%)" : "Amount (KES)"}
          percent={percent}
          value={rule.value}
          change={(value) => change({ ...rule, value })}
        />
      )}
    </>
  );
}
function PolicyEditor({ source, close }) {
  const [enabled, toggle] = useState(source.statutory_enabled);
  const [rules, setRules] = useState(() => source.statutory_rules.map((r) => ({ ...r, rule: rate(r.rule) })));
  const [active, setActive] = useState(!!source.welfare);
  const [w, setW] = useState(() => ({
    department_id: source.welfare?.department_id || "",
    head_teacher_id: source.welfare?.head_teacher_id || "",
    rule: rate(source.welfare?.rule),
  }));
  const departments = usePayroll("hr/departments", undefined, active);
  const teachers = usePayroll("hr/teachers", undefined, active);
  const ready =
    (!enabled || rules.length > 0) &&
    (!active ||
      (departments.isSuccess &&
        teachers.isSuccess &&
        departments.data.some((d) => d.is_active && d.id === w.department_id) &&
        teachers.data.some((t) => t.is_active && t.id === w.head_teacher_id)));
  return (
    <Write
      title="Payroll settings"
      submit="Save settings"
      ready={ready}
      close={close}
      save={(form) =>
        payrollApi.configure({
          expected_revision: source.revision,
          reason: form.get("reason").trim(),
          statutory_enabled: enabled,
          statutory_rules: rules.map((r) => ({ code: r.code.trim().toUpperCase(), rule: payload(r.rule) })),
          welfare: active ? { ...w, rule: payload(w.rule) } : null,
        })
      }
    >
      <label className="pay-toggle">
        <input type="checkbox" checked={enabled} onChange={(e) => toggle(e.target.checked)} />
        Enable statutory deductions
      </label>
      <p>Turning this off keeps your rules. Use reviewed manual amounts for complex deductions.</p>
      {enabled && !rules.length && <p>Add a rule to enable deductions.</p>}
      <Rows label="Statutory rule" rows={rules} change={setRules} blank={{ code: "", rule: rate() }}>
        {(r, update) => (
          <>
            <label>
              Deduction code
              <input
                required
                maxLength={40}
                value={r.code}
                onChange={(e) => update({ ...r, code: e.target.value })}
              />
            </label>
            <Rate manual rule={r.rule} change={(rule) => update({ ...r, rule })} />
          </>
        )}
      </Rows>
      <label className="pay-toggle">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Enable school welfare
      </label>
      {active ? (
        <>
          <p>
            Only participating staff contribute. Choose an active HR department and teacher. This assignment
            grants no payroll access.
          </p>
          <Result query={departments}>
            {(rows) => (
              <label>
                Welfare department
                <select
                  required
                  value={w.department_id}
                  onChange={(e) => setW({ ...w, department_id: e.target.value })}
                >
                  <option value="">Select active department</option>
                  {rows
                    .filter((d) => d.is_active)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </Result>
          <Result query={teachers}>
            {(rows) => (
              <label>
                Welfare head
                <select
                  required
                  value={w.head_teacher_id}
                  onChange={(e) => setW({ ...w, head_teacher_id: e.target.value })}
                >
                  <option value="">Select active teacher</option>
                  {rows
                    .filter((t) => t.is_active)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.first_name} {t.last_name} · {t.employee_number || t.email || t.id}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </Result>
          <Rate rule={w.rule} change={(rule) => setW({ ...w, rule })} />
        </>
      ) : (
        source.welfare && <p>Saving removes the current welfare assignment.</p>
      )}
    </Write>
  );
}
function rateText(rule) {
  return rule.mode === "MANUAL"
    ? "Manual"
    : rule.mode === "FIXED"
      ? kes(rule.amount)
      : decimal(rule.bps) + "% of gross";
}
function Welfare({ w }) {
  const departments = usePayroll("hr/departments");
  const teachers = usePayroll("hr/teachers");
  return (
    <Result query={departments}>
      {(ds) => (
        <Result query={teachers}>
          {(ts) => {
            const d = ds.find((r) => r.id === w.department_id);
            const t = ts.find((r) => r.id === w.head_teacher_id);
            return (
              <>
                <p>
                  {d?.name || "Unknown department"} ·{" "}
                  {t ? t.first_name + " " + t.last_name : "Unknown teacher"}
                </p>
                <strong>{rateText(w.rule)}</strong>
                {(!d?.is_active || !t?.is_active) && (
                  <p role="alert">Choose an active department and teacher before payroll.</p>
                )}
              </>
            );
          }}
        </Result>
      )}
    </Result>
  );
}
export function Policy() {
  const query = usePayroll("settings");
  const [edit, setEdit] = useState(null);
  return (
    <>
      <Result query={query}>
        {(s) => (
          <div className="space-y-3">
            <button className="btn-primary" onClick={() => setEdit(s)}>
              {s.revision ? "Edit settings" : "Review payroll settings"}
            </button>
            <div className="grid gap-3 sm:grid-cols-2">
              <article className="settings-box space-y-2">
                <h2>Statutory deductions · {s.statutory_enabled ? "On" : "Off"}</h2>
                {s.statutory_rules.map((r) => (
                  <p key={r.code}>
                    {r.code} · {rateText(r.rule)}
                  </p>
                ))}
                <p>Settings apply to future calculations. Review statutory obligations separately.</p>
              </article>
              <article className="settings-box space-y-2">
                <h2>School welfare · {s.welfare ? "On" : "Off"}</h2>
                {s.welfare ? (
                  <Welfare w={s.welfare} />
                ) : (
                  <p>Create a welfare department in Staff & HR, then assign its teacher lead here.</p>
                )}
              </article>
            </div>
          </div>
        )}
      </Result>
      {edit && <PolicyEditor source={edit} close={() => setEdit(null)} />}
    </>
  );
}
function SalaryEditor({ person, source, month, settings, close }) {
  const [basic, setBasic] = useState(decimal(source?.basic));
  const [lines, setLines] = useState(() =>
    Object.fromEntries(
      ["allowances", "deductions", "statutory_amounts"].map((key) => [
        key,
        (source?.[key] || []).map((l) => ({ ...l, amount: decimal(l.amount) })),
      ]),
    ),
  );
  const [recurring, setRecurring] = useState(source?.recurring ?? false);
  const [member, setMember] = useState(source?.welfare_member ?? false);
  const manual = settings.statutory_rules
    .filter((r) => settings.statutory_enabled && r.rule.mode === "MANUAL")
    .map((r) => r.code);
  return (
    <Write
      title={source ? "Edit salary plan" : "New salary plan"}
      close={close}
      submit="Save salary"
      save={(form) =>
        payrollApi.salary(person.id, {
          expected_revision: source?.revision ?? 0,
          effective_month: form.get("month"),
          reason: form.get("reason").trim(),
          basic: minor(basic),
          welfare_member: member,
          recurring,
          ...Object.fromEntries(
            Object.entries(lines).map(([key, rows]) => [
              key,
              rows.map((r) => ({ ...r, amount: minor(r.amount) })),
            ]),
          ),
        })
      }
    >
      <strong>
        {person.first_name} {person.last_name} · {person.staff_code}
      </strong>
      <label>
        Effective month
        <input
          type="month"
          name="month"
          required
          defaultValue={source?.effective_month || month}
          readOnly={!!source}
        />
      </label>
      <Amount label="Basic salary (KES)" value={basic} change={setBasic} />
      <label className="pay-toggle">
        <input type="checkbox" checked={recurring} onChange={(e) => setRecurring(e.target.checked)} />
        Repeat plan each month
      </label>
      <p>
        All items repeat together. For partial or transfer months, enter reviewed amounts for that month only.
      </p>
      <label className="pay-toggle">
        <input type="checkbox" checked={member} onChange={(e) => setMember(e.target.checked)} />
        Welfare member
      </label>
      <p>
        {settings.welfare
          ? "Member contribution · " + rateText(settings.welfare.rule)
          : "Welfare is currently off school-wide."}
      </p>
      {manual.length > 0 && (
        <p>
          Manual amounts required this month · {manual.join(", ")}. Enter zero explicitly where appropriate.
        </p>
      )}
      {[
        ["allowances", "Allowance"],
        ["deductions", "Other deduction"],
        ["statutory_amounts", "Manual statutory amount"],
      ].map(([key, label]) => {
        const code = key === "statutory_amounts";
        const field = code ? "code" : "name";
        return (
          <Rows
            key={key}
            label={label}
            rows={lines[key]}
            change={(rows) => setLines({ ...lines, [key]: rows })}
            blank={{ [field]: "", amount: "" }}
          >
            {(l, update) => (
              <>
                <label>
                  {code ? "Statutory code" : "Item name"}
                  <input
                    required
                    maxLength={code ? 40 : 100}
                    value={l[field]}
                    onChange={(e) => update({ ...l, [field]: e.target.value })}
                  />
                </label>
                <Amount
                  zero={code}
                  label="Amount (KES)"
                  value={l.amount}
                  change={(amount) => update({ ...l, amount })}
                />
              </>
            )}
          </Rows>
        );
      })}
    </Write>
  );
}
export function Salaries({ month }) {
  const [id, setId] = useState("");
  const [edit, setEdit] = useState(null);
  const settings = usePayroll("settings");
  const people = usePayroll("hr/staff");
  const person = people.data?.find((p) => p.id === id);
  return (
    <div className="space-y-4">
      <Person value={id} change={setId} />
      <Result query={settings}>
        {(policy) =>
          person && (
            <>
              <button className="btn-primary" onClick={() => setEdit({ person, policy })}>
                New salary plan
              </button>
              <List key={id} path={"staff/" + id + "/salaries"}>
                {(s) => (
                  <article key={s.id} className="settings-box space-y-2">
                    <h2>
                      {s.effective_month} · {s.recurring ? "Recurring" : "One month"}
                    </h2>
                    <p>
                      Basic · {kes(s.basic)} · Welfare {s.welfare_member ? "member" : "off"}
                    </p>
                    {[
                      ["Allowance", s.allowances],
                      ["Deduction", s.deductions],
                      ["Statutory", s.statutory_amounts],
                    ].flatMap(([group, items]) =>
                      items.map((line, i) => (
                        <p key={group + i}>
                          {group} · {line.name || line.code} · {kes(line.amount)}
                        </p>
                      )),
                    )}
                    <button className="btn-secondary" onClick={() => setEdit({ person, policy, source: s })}>
                      Edit salary plan
                    </button>
                  </article>
                )}
              </List>
            </>
          )
        }
      </Result>
      {edit && (
        <SalaryEditor
          month={month}
          person={edit.person}
          settings={edit.policy}
          source={edit.source}
          close={() => setEdit(null)}
        />
      )}
    </div>
  );
}
