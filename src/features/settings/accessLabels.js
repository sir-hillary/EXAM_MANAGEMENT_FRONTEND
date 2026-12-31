export const fullName = (r) => [r.first_name, r.last_name].filter(Boolean).join(" ");
export const learnerName = (r) =>
  [r.learner_first_name, r.learner_last_name, r.learner_admission_number].filter(Boolean).join(" ");
export const guardianName = (r) => [r.guardian_first_name, r.guardian_last_name].filter(Boolean).join(" ");
export const titles = {
  link: "Link account",
  relink: "Replace login",
  activate: "Activate login",
  deactivate: "Deactivate login",
  revoke: "Revoke access",
  verify: "Verify relationship",
  reject: "Reject relationship",
};
export const isFamily = (kind) => kind === "relationships";
