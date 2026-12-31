import { useState } from "react";
import { examinationsApi } from "../../api/examinations.api.js";
import { ErrorMessage } from "../academic/AcademicCommon.jsx";
import { useExaminationMutation } from "./examinationUtils.js";

export default function ClearanceSettings({ examination }) {
  const current = examination.fee_clearance_policy ?? "NONE";
  const [policy, setPolicy] = useState(current);
  const save = useExaminationMutation("Fee clearance updated.", ["division-exams", "division-papers", "assigned-papers", "assessment-management", "assessment-paper"]);
  const closed = examination.status === "CLOSED";
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-slate-900">Examination and assessment clearance</h2>
      <p className="my-2 max-w-3xl text-sm text-slate-600">
        Each required invoice must exist and be fully paid. Pending learners stay on the roster.
        Their assessments and final paper submission are locked until clearance.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="fee-policy" className="text-sm font-medium">Required fees</label>
        <select id="fee-policy" className="rounded-lg border border-slate-300 p-2" value={policy}
          disabled={closed || save.isPending} onChange={(event) => setPolicy(event.target.value)}>
          <option value="NONE">None — open to everyone</option>
          <option value="SCHOOL">School fees for this term</option>
          <option value="EXAM">Exam fees for this examination</option>
          <option value="BOTH">Both school and exam fees</option>
        </select>
        {!closed && <button type="button" className="btn-primary" disabled={save.isPending || policy === current}
          onClick={() => save.mutate(() => examinationsApi.setClearance(examination.id, policy))}>
          Save clearance
        </button>}
      </div>
      {save.isError && <ErrorMessage error={save.error} />}
    </section>
  );
}
