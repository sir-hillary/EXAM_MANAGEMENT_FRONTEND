/**
 * Central status-to-tone mapping for statuses that actually occur in
 * the live frontend (verified against feature code): announcement and
 * timetable/session lifecycles, examination lifecycle, attendance
 * register/record statuses, assessment outcomes, and incident statuses.
 * Unknown statuses render neutral with their original text preserved.
 */
const STATUS_TONES = {
  DRAFT: "bg-amber-100 text-amber-800",
  SCHEDULED: "bg-purple-100 text-purple-800",
  PUBLISHED: "bg-green-100 text-green-800",
  WITHDRAWN: "bg-gray-200 text-gray-700",
  ACTIVE: "bg-blue-100 text-blue-800",
  INACTIVE: "bg-gray-100 text-gray-600",
  CLOSED: "bg-slate-200 text-slate-700",
  SUBMITTED: "bg-green-100 text-green-800",
  REOPENED: "bg-blue-100 text-blue-800",
  APPROVED: "bg-green-100 text-green-800",
  REJECTED: "bg-red-100 text-red-800",
  REPORTED: "bg-amber-100 text-amber-800",
  UNDER_REVIEW: "bg-amber-100 text-amber-800",
  RESOLVED: "bg-slate-200 text-slate-700",
  PRESENT: "bg-green-100 text-green-800",
  ABSENT: "bg-red-100 text-red-800",
  LATE: "bg-amber-100 text-amber-800",
  EXCUSED: "bg-purple-100 text-purple-800",
  ASSESSED: "bg-green-100 text-green-800",
  NOT_ASSESSED: "bg-gray-100 text-gray-600",
  INCOMPLETE: "bg-amber-100 text-amber-800",
  NO_ACTION: "bg-gray-100 text-gray-600",
  WARNING_ISSUED: "bg-amber-100 text-amber-800",
  MISCONDUCT_CONFIRMED: "bg-red-100 text-red-800",
  REFERRED: "bg-purple-100 text-purple-800",
  FINALIZED: "bg-blue-100 text-blue-800",
};

const StatusBadge = ({ status, tone, children, className = "" }) => {
  const label = children ?? status ?? "";
  const classes = tone ?? STATUS_TONES[String(status).toUpperCase()] ?? "bg-slate-100 text-slate-700";
  return <span className={`badge ${classes} ${className}`}>{label}</span>;
};

export default StatusBadge;
