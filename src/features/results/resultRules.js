export function resultActions(result) {
  const current = result.calculation_status === "COMPLETE" && !result.stale;
  const actions = [];
  if (current && result.lifecycle_status === "DRAFT") actions.push("submit");
  if (current && result.lifecycle_status === "SUBMITTED") actions.push("approve");
  if (current && result.lifecycle_status === "APPROVED") actions.push("publish");
  if (["SUBMITTED", "APPROVED", "PUBLISHED"].includes(result.lifecycle_status)) actions.push("reopen");
  return actions;
}

export function resultStatus(result) {
  if (result.stale) return "Stale";
  if (result.calculation_status !== "COMPLETE") return result.calculation_status.replaceAll("_", " ");
  return result.lifecycle_status === "DRAFT" ? "Calculated" : result.lifecycle_status;
}
