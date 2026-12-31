import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { attendanceApi } from "../../api/attendance.api";
import { useAuth } from "../../context/AuthContext";
import { nairobiDay } from "./analytics";

const statuses = [
  { key: "SUBMITTED", label: "Submitted", color: "#0f766e" },
  { key: "DRAFT", label: "Draft", color: "#e9a22b" },
  { key: "REOPENED", label: "Reopened", color: "#6366f1" },
];

export default function RegisterActivity() {
  const { user } = useAuth();
  const [picked, setPicked] = useState("");
  const today = nairobiDay();
  const day = picked || today;
  const queries = useQueries({
    queries: statuses.map(({ key }) => ({
      queryKey: ["attendance", "dashboard", user?.id ?? user?.email, day, key],
      queryFn: async () => {
        const result = await attendanceApi.listRegisters({
          page: 1,
          limit: 1,
          date_from: day,
          date_to: day,
          status: key,
        });
        const count = result?.meta?.total;
        if (!Number.isSafeInteger(count) || count < 0) throw Error("Missing register total");
        return count;
      },
      retry: false,
      gcTime: 0,
    })),
  });
  const counts = queries.map((q) => q.data ?? 0);
  const total = counts.reduce((a, b) => a + b, 0);
  const first = total ? (counts[0] / total) * 100 : 0;
  const second = total ? ((counts[0] + counts[1]) / total) * 100 : 0;
  return (
    <section
      aria-label="Attendance register activity"
      className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-slate-900">Attendance registers</h2>
          <p className="text-xs text-slate-600">Register status for the selected day</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="Register date"
            type="date"
            className="min-h-11 min-w-0 rounded-lg border border-slate-300 px-2 text-sm"
            value={day}
            max={today}
            onChange={(e) => {
              if (e.target.validity.valid) setPicked(e.target.value);
            }}
          />
          <button
            className="btn-secondary min-h-11"
            onClick={() => {
              if (day === today) queries.forEach((q) => q.refetch());
              setPicked("");
            }}
          >
            Today
          </button>
        </div>
      </div>
      {queries.some((q) => q.isError) ? (
        <p role="alert" className="my-5 text-sm text-red-700">
          Register counts unavailable.{" "}
          <button className="underline" onClick={() => queries.forEach((q) => q.refetch())}>
            Retry attendance
          </button>
        </p>
      ) : queries.some((q) => q.isLoading) ? (
        <p role="status" className="my-5">
          Loading register counts…
        </p>
      ) : total === 0 ? (
        <p className="my-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No registers for this date.</p>
      ) : (
        <div className="my-5 flex flex-wrap items-center gap-5">
          <div
            className="grid size-28 place-items-center rounded-full"
            style={{
              background:
                "conic-gradient(" +
                statuses[0].color +
                " 0 " +
                first +
                "%, " +
                statuses[1].color +
                " 0 " +
                second +
                "%, " +
                statuses[2].color +
                " 0)",
            }}
          >
            <div className="flex size-[88px] flex-col items-center justify-center rounded-full bg-white">
              <strong className="text-2xl text-navy-900">{total}</strong>
              <span className="text-xs text-slate-600">Registers</span>
            </div>
          </div>
          <dl className="min-w-36 flex-1 divide-y divide-slate-100 text-sm">
            {statuses.map(({ key, label, color }, index) => (
              <div key={key} className="flex justify-between gap-2 py-2">
                <dt>
                  <span
                    className="mr-2 inline-block size-2.5 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  {label}
                </dt>
                <dd className="font-semibold tabular-nums">{counts[index]}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <Link to="/attendance" className="inline-flex items-center gap-1 text-sm font-semibold text-teal-800">
        Open registers <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}
