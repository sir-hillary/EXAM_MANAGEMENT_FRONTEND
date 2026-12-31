import { Check } from "lucide-react";
import { kes } from "../../api/school.api";

const steps = ["APPLIED", "ASSESSED", "OFFERED", "ACCEPTED", "ENROLLED"];
const nextSteps = {
  APPLIED: "Record assessment",
  ASSESSED: "Prepare an offer",
  OFFERED: "Confirm acceptance",
};
export function ApplicationProgress({ application, compact = false }) {
  const current = application.learner_id ? "ENROLLED" : application.stage;
  const index = steps.indexOf(current);
  return (
    <ol aria-label="Application progress" className="flex gap-1">
      {steps.map((step, i) => (
        <li key={step} aria-current={i === index ? "step" : undefined} className="min-w-0 flex-1 text-center">
          <div className={"mb-1 h-1.5 rounded-full " + (i <= index ? "bg-teal-600" : "bg-slate-200")} />
          <span className={compact ? "sr-only" : "text-[10px] font-medium text-slate-600 sm:text-xs"}>
            {step[0] + step.slice(1).toLowerCase()}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function ApplicationNext({ application: a, plan, payment }) {
  if (a.learner_id)
    return (
      <p className="flex items-center gap-1 text-teal-800">
        <Check size={15} /> Enrollment complete
      </p>
    );
  if (nextSteps[a.stage]) return <p>Next · {nextSteps[a.stage]}</p>;
  const required = ["OPTIONAL", "NONE"].includes(payment) ? 0 : (a.initial_fee ?? plan?.initial_fee);
  if (required == null || a.paid == null) return <p>Check payment requirements</p>;
  const due = Math.max(0, required - a.paid);
  return due ? (
    <p className="text-amber-800">Initial payment due · {kes(due)}</p>
  ) : (
    <p className="text-teal-800">Next · Verify guardian and placement</p>
  );
}
