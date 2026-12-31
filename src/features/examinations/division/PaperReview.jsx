const issues = {
  MISSING_OFFERING: "Activate the missing subject offering in Teaching.",
  NO_EXAMINER: "Assign a teacher for the full exam window in Teaching.",
  SELECT_EXAMINER: "Choose one eligible examiner, then refresh the preview.",
};

export default function PaperReview({ plan, choices = {}, choose }) {
  const count = plan.classes.reduce((total, c) => total + c.learner_count, 0);
  const papers = plan.classes.flatMap((c) => c.subjects.flatMap((s) => s.papers));
  return (
    <div className="space-y-3">
      <div className="exam-summary">
        {[
          [plan.classes.length, "Classes"],
          [count, "Learners"],
          [papers.length, "Class papers"],
        ].map(([n, label]) => (
          <div key={label}>
            <p>{label}</p>
            <p>{n}</p>
          </div>
        ))}
      </div>
      <p className="text-sm">
        Fee clearance ·{" "}
        <strong>
          {
            { NONE: "None", BOTH: "School and exam fees", SCHOOL: "School fees", EXAM: "Exam fees" }[
              plan.fee_clearance_policy
            ]
          }
        </strong>
      </p>
      {plan.classes.map((room, i) => {
        const problems = room.subjects.flatMap((s) => s.papers).filter((p) => p.issue).length;
        return (
          <details key={room.class_id} open={i === 0 || problems > 0} className="settings-box">
            <summary className="cursor-pointer py-2 font-semibold">
              {room.grade_name}
              {room.class_name !== room.grade_name && " · " + room.class_name} · {room.learner_count} learners{" "}
              {problems > 0 && <span className="text-amber-800"> · {problems} to resolve</span>}
            </summary>
            {room.subjects.map((s) => (
              <div key={s.code} className="border-t border-slate-200 py-3 space-y-2">
                <h3 className="font-semibold">
                  {s.name}{" "}
                  <span className="text-xs font-medium text-slate-500">{s.mode.replaceAll("_", " ")}</span>
                </h3>
                {s.papers.map((p, index) => {
                  const key = [room.class_id, s.code, index].join("/");
                  const label = p.subject_ids
                    .map((id) => s.components.find((c) => c.subject_id === id)?.subject_name)
                    .join(" + ");
                  const weight = s.components[index]?.weight_percentage;
                  return (
                    <div
                      key={key}
                      className="grid gap-2 rounded-xl bg-slate-50 p-3 text-sm sm:grid-cols-2 sm:items-center"
                    >
                      <div>
                        {label} · <strong>/{p.maximum_marks}</strong>
                        {weight && " · " + weight + "%"}
                      </div>
                      {choose && p.eligible.length > 0 ? (
                        <select
                          aria-label={"Examiner for " + room.class_name + " " + label}
                          className="input-field min-w-0 w-full"
                          value={choices[key] ?? p.examiner?.assignment_id ?? ""}
                          onChange={(e) => choose(key, e.target.value)}
                        >
                          <option value="" disabled>
                            Choose examiner
                          </option>
                          {p.eligible.map((a) => (
                            <option key={a.assignment_id} value={a.assignment_id}>
                              {a.teacher_name} ·{" "}
                              {s.components.find((c) => c.subject_id === a.subject_id)?.subject_code} ·{" "}
                              {a.assignment_id.slice(0, 6)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span>{p.examiner?.teacher_name}</span>
                      )}
                      {p.issue && (
                        <p className="text-amber-900 sm:col-span-2">{issues[p.issue] || p.issue}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </details>
        );
      })}
    </div>
  );
}
