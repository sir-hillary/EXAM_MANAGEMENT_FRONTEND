// Totals arrive as decimal strings of minor units and may exceed Number.MAX_SAFE_INTEGER.
export function money(value) {
  if (value == null) return "—";
  const amount = BigInt(value);
  const abs = amount < 0n ? -amount : amount;
  return (
    (amount < 0n ? "−" : "") +
    "KES " +
    (abs / 100n).toLocaleString("en-KE") +
    "." +
    String(abs % 100n).padStart(2, "0")
  );
}
export const person = (r) =>
  [r.first_name, r.last_name, r.admission_number].filter(Boolean).join(" ") || "Applicant";
export const dateTime = (value) =>
  new Date(value).toLocaleString("en-GB", {
    timeZone: "Africa/Nairobi",
    dateStyle: "medium",
    timeStyle: "short",
  });
