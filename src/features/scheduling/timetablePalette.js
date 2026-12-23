const colors = [
  "border-teal-500 bg-teal-50", "border-blue-500 bg-blue-50",
  "border-amber-500 bg-amber-50", "border-violet-500 bg-violet-50",
  "border-rose-500 bg-rose-50", "border-cyan-500 bg-cyan-50",
];

export function subjectColor(subject) {
  const key = subject.subject_code || subject.subject_id || subject.subject_name || "";
  const index = Array.from(key).reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % colors.length, 0);
  return colors[index];
}

export function pairKey(item, teacher = item) {
  return `${item.class_subject_allocation_id}:${teacher.teacher_id}`;
}
