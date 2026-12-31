export const modes = {
  INDIVIDUAL: ["Individual", "One teaching subject with its own marks."],
  COMBINED: ["Combined marks", "Add marks and maxima across components."],
  WEIGHTED: ["Weighted components", "Combine percentages using weights that total 100%."],
  SHARED_PAPER: ["Shared paper", "One score and one maximum across all selected subjects."],
};
export const normalize = (code) => code.trim().toUpperCase();
const validCode = (value) => /^[A-Z0-9][A-Z0-9_-]{0,49}$/.test(normalize(value));
export const weightTotal = (components) =>
  components.reduce((sum, c) => sum + Math.round(Number(c.weight_percentage || 0) * 100), 0) / 100;
export const effectiveMax = (item, grade) =>
  item.grade_overrides?.find((o) => o.grade_level_id === grade)?.maximum_marks ?? item.maximum_marks;
export const blankSubject = () => ({ name: "", code: "", mode: "INDIVIDUAL", components: [], examiners: [] });

export function draftOf(source) {
  return source
    ? {
        name: source.name,
        code: source.code,
        subjects: source.subjects.map((s) => ({
          ...s,
          examiners: source.examiners.filter((e) => e.exam_subject_code === s.code),
        })),
      }
    : { name: "", code: "", subjects: [blankSubject()] };
}

function maxima(item) {
  return {
    maximum_marks: Number(item.maximum_marks),
    ...(item.grade_overrides?.length
      ? {
          grade_overrides: item.grade_overrides.map((o) => ({
            grade_level_id: o.grade_level_id,
            maximum_marks: Number(o.maximum_marks),
          })),
        }
      : {}),
  };
}
export function toPayload(draft, config, source) {
  return {
    ...(source
      ? { expected_version: source.version }
      : { division_id: config.division_id, code: normalize(draft.code) }),
    name: draft.name.trim(),
    reason: draft.reason.trim(),
    configuration_id: config.id,
    subjects: draft.subjects.map((s) => ({
      name: s.name.trim(),
      code: normalize(s.code),
      mode: s.mode,
      ...(s.mode === "SHARED_PAPER" ? maxima(s) : {}),
      components: s.components.map((c) => ({
        subject_id: c.subject_id,
        ...(s.mode === "SHARED_PAPER" ? {} : maxima(c)),
        ...(s.mode === "WEIGHTED" ? { weight_percentage: Number(c.weight_percentage) } : {}),
      })),
    })),
    examiners: draft.subjects.flatMap((s) =>
      s.examiners.map((e) => ({
        exam_subject_code: normalize(s.code),
        assignment_id: e.assignment_id,
        starts_on: e.starts_on,
        ends_on: e.ends_on,
      })),
    ),
  };
}

export function draftError(draft, subjects, grades) {
  if (!draft.name.trim() || !validCode(draft.code)) return "Enter a template name and a valid code.";
  const used = new Set(),
    codes = new Set();
  let nominations = 0;
  for (const [index, s] of draft.subjects.entries()) {
    const title = s.name.trim() || "Subject " + (index + 1);
    const code = normalize(s.code);
    if (!s.name.trim() || !validCode(code) || codes.has(code))
      return title + " needs a name and a unique valid code.";
    codes.add(code);
    if (s.mode === "INDIVIDUAL" ? s.components.length !== 1 : s.components.length < 2)
      return (
        title +
        " needs " +
        (s.mode === "INDIVIDUAL" ? "one teaching subject." : "at least two teaching subjects.")
      );
    for (const c of s.components) {
      if (used.has(c.subject_id) || !subjects.some((row) => row.id === c.subject_id))
        return title + " contains a duplicate or inactive teaching subject.";
      used.add(c.subject_id);
    }
    const shared = s.mode === "SHARED_PAPER";
    for (const row of shared ? [s] : s.components) {
      if (!(Number(row.maximum_marks) > 0)) return title + " needs a positive maximum.";
      for (const item of row.grade_overrides || []) {
        if (!grades.some((g) => g.id === item.grade_level_id) || !(Number(item.maximum_marks) > 0))
          return title + " needs valid grade overrides.";
      }
    }
    if (
      s.mode === "WEIGHTED" &&
      (weightTotal(s.components) !== 100 || s.components.some((c) => !(Number(c.weight_percentage) > 0)))
    )
      return title + " needs positive weights totalling 100%.";
    const assigned = new Set();
    for (const e of s.examiners) {
      const key = e.class_id + "/" + (shared ? "paper" : e.subject_id);
      if (assigned.has(key)) return title + " has a duplicate examiner slot.";
      if (!s.components.some((c) => c.subject_id === e.subject_id))
        return title + " has an examiner for a removed component.";
      assigned.add(key);
      nominations++;
    }
  }
  if (nominations > 300) return "Use up to 300 examiner nominations.";
  if (!draft.reason?.trim()) return "Enter a reason for this version.";
  return "";
}
