import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Panel, SaveForm, Field, Picker, Load, PlanPicker, Balance, ClassChoice } from "./Common";
import { useSchool } from "./useSchool";
import { school, kes } from "../../api/school.api";
import { ErrorMessage } from "../academic/AcademicCommon";

function Exception({ student, next, repeat }) {
  const [action, setAction] = useState("");
  const plan = action === "REPEAT" ? repeat : next;
  const prefix = student.id + "-";
  return (
    <div className="grid gap-3 border-b border-slate-100 py-3 sm:grid-cols-2">
      <p className="self-center">
        {student.first_name} {student.last_name} · {student.admission_number}
      </p>
      <Field
        name={prefix + "action"}
        label="Exception"
        optional
        options={["PROMOTE", "REPEAT", "TRANSFER", "GRADUATE"]}
        value={action}
        onChange={(e) => setAction(e.target.value)}
      />
      {action && (
        <>
          <Field name={prefix + "reason"} label="Reason" maxLength={500} />
          {["PROMOTE", "REPEAT"].includes(action) && (
            <>
              <Field
                optional
                name={prefix + "residence"}
                label="Change residence"
                options={["DAY", "BOARDING"]}
              />
              {plan && <ClassChoice key={plan.id} plan={plan} name={prefix + "class_id"} />}
            </>
          )}
        </>
      )}
    </div>
  );
}
export default function Promotions({ plans }) {
  const [source, setSource] = useState(""),
    [next, setNext] = useState(""),
    [repeat, setRepeat] = useState("");
  const roster = useSchool("@classLearners", source, !!source);
  const preview = useMutation({ mutationFn: (body) => school("promotions/preview", body), gcTime: 0 });
  return (
    <>
      {preview.data && (
        <Panel
          title="Review year-end decisions"
          action={
            <button className="btn-secondary" onClick={() => preview.reset()}>
              Edit decisions
            </button>
          }
        >
          {preview.data.decisions.map((d) => (
            <div key={d.learner_id} className="border-b py-3">
              <strong>
                {d.name} · {d.admission_number}
              </strong>{" "}
              — {d.action}{" "}
              {d.destination && (
                <p>
                  {d.destination.class_name} · {d.destination.residence} · {kes(d.destination.invoice_amount)}{" "}
                  · {d.destination.starts_on}
                </p>
              )}
              <p>{d.reason}</p>
            </div>
          ))}
          <SaveForm
            label="Commit promotion"
            confirm="Apply all reviewed placements, archives and invoices?"
            submit={() =>
              school("promotions/commit", { ...preview.variables, preview_hash: preview.data.preview_hash })
            }
            after={() => {
              preview.reset();
              setSource("");
            }}
          >
            <p>Commit on or after the final school day, before closing the academic year.</p>
          </SaveForm>
        </Panel>
      )}
      <div hidden={!!preview.data}>
        <Panel title="Year-end promotion">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const v = Object.fromEntries(new FormData(e.currentTarget));
              const exceptions = roster.data.flatMap(({ id }) => {
                const read = (k) => v[id + "-" + k];
                return read("action")
                  ? [
                      {
                        learner_id: id,
                        action: read("action"),
                        reason: read("reason"),
                        class_id: read("class_id") || undefined,
                        residence: read("residence") || undefined,
                      },
                    ]
                  : [];
              });
              preview.mutate({
                source_class_id: source,
                next_plan_id: next || undefined,
                repeat_plan_id: repeat || undefined,
                balance: v.balance,
                default_residence: v.default_residence || undefined,
                exceptions,
              });
            }}
          >
            <fieldset disabled={preview.isPending} className="space-y-4">
              <Picker
                kind="classes"
                label="Current class"
                format={(c) => [c.academic_year_code, c.grade_code, c.name].join(" · ")}
                value={source}
                onChange={(e) => setSource(e.target.value)}
              />
              <div className="grid sm:grid-cols-2 gap-3">
                <PlanPicker
                  optional
                  plans={plans}
                  label="Promotion plan"
                  value={next}
                  onChange={(e) => setNext(e.target.value)}
                />
                <PlanPicker
                  optional
                  plans={plans}
                  label="Repetition plan"
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value)}
                />
                <Balance />
                <Field
                  label="Fallback for unknown residence"
                  name="default_residence"
                  optional
                  options={["DAY", "BOARDING"]}
                />
              </div>
              {source && (
                <Load query={roster} empty="No open placements in this class.">
                  {(rows) => (
                    <>
                      <p>
                        All {rows.length} students will be promoted unless you specify an exception. Choose
                        PROMOTE for an individual placement override.
                      </p>
                      {rows.map((s) => (
                        <Exception
                          key={s.id}
                          student={s}
                          next={plans.find((p) => p.id === next)}
                          repeat={plans.find((p) => p.id === repeat)}
                        />
                      ))}
                      <button className="btn-primary">Preview promotion</button>
                    </>
                  )}
                </Load>
              )}
              <ErrorMessage error={preview.error} />
            </fieldset>
          </form>
        </Panel>
      </div>
    </>
  );
}
