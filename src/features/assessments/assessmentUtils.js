export function assessmentErrorMessage(error) {
  return error?.response?.data?.error
    ?? error?.response?.data?.message
    ?? error?.message
    ?? "The assessment request failed. Your changes are still available to retry.";
}

export function readableBatchError(error, roster) {
  let message = assessmentErrorMessage(error);
  for (const learner of roster) {
    const learnerId = learner.learner_id;
    if (learnerId && message.includes(learnerId)) {
      const name = `${learner.first_name} ${learner.last_name}`.trim();
      const identity = learner.admission_number
        ? `${learner.admission_number} · ${name}`
        : name;
      message = message.replaceAll(learnerId, identity);
    }
  }
  return message;
}

export function paperStatusLabel(status) {
  return ({
    DRAFT: "Draft",
    SUBMITTED: "Submitted",
    REOPENED: "Reopened",
  })[status] ?? status ?? "Unknown";
}

export function paperStatusClasses(status) {
  return ({
    DRAFT: "bg-amber-50 text-amber-800 ring-amber-200",
    SUBMITTED: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    REOPENED: "bg-blue-50 text-blue-800 ring-blue-200",
  })[status] ?? "bg-slate-50 text-slate-700 ring-slate-200";
}

export function formatAssessmentDate(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not recorded"
    : date.toLocaleString();
}

export function paperWorkspaceHref(row) {
  const base = `/assessments/examinations/${encodeURIComponent(row.examination_id)}`
    + `/classes/${encodeURIComponent(row.class_id)}`
    + `/subjects/${encodeURIComponent(row.examination_subject_id)}`
    + `/papers/${encodeURIComponent(row.paper_id)}`;
  const params = new URLSearchParams({
    className: row.class_name ?? "",
    subjectName: row.subject_name ?? "",
  });
  return `${base}?${params.toString()}`;
}
