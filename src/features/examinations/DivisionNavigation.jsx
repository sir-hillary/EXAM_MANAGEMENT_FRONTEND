import { Link } from "react-router-dom";
import { ClipboardList, FileCheck, ChartColumn } from "lucide-react";

export default function DivisionNavigation({ id, current }) {
  const exam = encodeURIComponent(id);
  const steps = [
    ["plan", "Exam plan", "/examinations/division/" + exam, ClipboardList],
    ["papers", "View division papers", "/assessments/division?exam=" + exam, FileCheck],
    ["results", "Results and ranking", "/division-results/" + exam, ChartColumn],
  ];
  return (
    <nav aria-label="Division examination workflow" className="exam-sections">
      {steps.map(([step, label, to, Icon]) => (
        <Link key={step} to={to} aria-current={current === step ? "page" : undefined}
          className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl p-2 text-center text-xs font-semibold sm:flex-row sm:gap-2 sm:text-sm">
          <Icon size={18} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
