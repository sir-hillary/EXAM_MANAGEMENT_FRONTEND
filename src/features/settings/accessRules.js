export const roleLabel = (code) =>
  code
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/^Hr /, "HR ");
export const scopeLabel = {
  class: "Class",
  department: "Department",
  allocation: "Subject offering",
  division: "Division",
  school: "Whole school",
};
export function canManage(access) {
  return access?.school_permissions?.includes("access.manage") === true;
}
export function canReview(access, classId) {
  return (
    access?.school_permissions?.includes("results.readiness") === true ||
    access?.grants?.some(
      (g) =>
        !g.revoked_at &&
        g.permissions?.includes("results.readiness") &&
        (!classId || g.role_code !== "class_teacher" || g.scope_id === classId),
    ) === true
  );
}

export function hasDuty(access, permission) {
  return access?.grants?.some(g => !g.revoked_at && !g.scope_id &&
    g.permissions?.includes(permission)) === true;
}

const descriptions = {
  "finance.read": "View fee balances, receipts and statements.",
  "finance.collect": "Record payments. Reversals require an administrator.",
  "hr.read": "Read staff, employment, attendance and leave records.",
  "hr.attendance": "Record staff attendance.",
  "payroll.prepare": "Preview payroll, including salary details. Finalization, payment and payroll history require an administrator.",
  "admissions.manage": "Search guardians, create contacts and stage applications when school intake is enabled.",
  "results.readiness": "View exam readiness, including individual learner marks and missing assessments in this scope.",
};

export function describePermissions(permissions = []) {
  return permissions.map(key => descriptions[key] || key).join(" ") || "No additional access enabled.";
}
