import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  ChevronRight,
  CalendarCheck,
  RefreshCw,
  Wallet,
  UsersRound,
  Megaphone,
  ClipboardList,
  BookOpen,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { familyApi } from "../../api/family.api";
import { communicationsApi } from "../../api/communications.api";
import { GuardianReportList } from "../results/GuardianReports";
import { money } from "../school/financeFormat";
import { useFamily } from "./useFamily";
import FamilyStatus from "./FamilyStatus";
import FamilyStatement from "./FamilyStatement";

const day = (value) =>
  new Date(value + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const fullName = (c) => c.first_name + " " + c.last_name;
const panel = "rounded-3xl border border-slate-200 bg-white p-5 shadow-sm";

function SchoolLinks() {
  const unread = useQuery({
    queryKey: ["communications", "unread-count"],
    queryFn: () => communicationsApi.unreadCount(),
    retry: false,
  });
  const count = unread.isSuccess && unread.data?.data?.unread_count;
  return (
    <nav aria-label="Family shortcuts" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[
        [Bell, "Notifications", "/notifications"],
        [Megaphone, "School news", "/communications"],
        [UsersRound, "Admissions & consent", "/students"],
        [ClipboardList, "Incidents", "/incidents"],
      ].map(([Icon, label, path]) => (
        <Link
          key={path}
          to={path}
          className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm font-semibold hover:border-teal-500"
        >
          <span className="flex items-center justify-between text-teal-700">
            <Icon size={21} />
            {path === "/notifications" && count > 0 ? (
              <span className="rounded-full bg-teal-800 px-2 py-1 text-xs text-white">{count} unread</span>
            ) : (
              <ChevronRight size={16} />
            )}
          </span>
          {label}
        </Link>
      ))}
    </nav>
  );
}

function Child({ account, child }) {
  const [view, setView] = useState("Overview");
  const payer = child.can_view_fees === true;
  const mark = child.latest_attendance;
  const tabs = ["Overview", ...(payer ? ["Fees"] : []), "Reports"];
  return (
    <section className="space-y-4" aria-label={fullName(child)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 break-words">
          <h2 className="text-xl font-bold text-slate-900">{fullName(child)}</h2>
          <p className="text-sm text-slate-600">
            {[...new Set([child.grade_name, child.class_name].filter(Boolean)), child.admission_number]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div
          className="flex w-full rounded-2xl bg-slate-200/70 p-1 sm:w-auto"
          role="group"
          aria-label="Learner sections"
        >
          {tabs.map((t) => (
            <button
              key={t}
              aria-pressed={view === t}
              onClick={() => setView(t)}
              className={
                "min-h-11 flex-1 rounded-xl px-3 text-sm font-semibold sm:px-5 " +
                (view === t ? "bg-white text-teal-900 shadow-sm" : "text-slate-600")
              }
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      {view === "Overview" && (
        <div className="grid gap-3 sm:grid-cols-2">
          {payer && child.fees && (
            <button
              onClick={() => setView("Fees")}
              className="rounded-3xl bg-teal-900 p-5 text-left text-white hover:bg-teal-800 sm:row-span-2"
            >
              <span className="flex items-center gap-2 font-medium text-teal-100">
                <Wallet size={20} />
                Outstanding fees
              </span>
              <strong className="my-4 block break-words text-3xl tabular-nums">
                {money(child.fees.outstanding)}
              </strong>
              <span className="block text-sm text-teal-100">All terms · Includes opening debt</span>
              {child.fees.available_credit !== "0" && (
                <span className="block text-sm">Unused credit · {money(child.fees.available_credit)}</span>
              )}
              <span className="mt-6 flex items-center justify-between border-t border-white/20 pt-3 font-semibold">
                View statement <ChevronRight size={18} />
              </span>
            </button>
          )}
          <div className={panel}>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-teal-800">
              <CalendarCheck size={19} />
              Latest attendance
            </h3>
            <p className="mt-2 font-semibold">
              {mark ? (
                <>
                  <span className="capitalize">{mark.status.toLowerCase()}</span> · {day(mark.date)}
                </>
              ) : (
                "No submitted attendance yet"
              )}
            </p>
            <Link
              className="mt-2 inline-block text-sm font-semibold text-teal-800 underline"
              to="/attendance"
              state={{ learnerId: child.learner_id }}
            >
              Family attendance history
            </Link>
          </div>
          <button className={panel + " text-left hover:border-teal-500"} onClick={() => setView("Reports")}>
            <span className="flex items-center gap-2 text-sm font-semibold text-teal-800">
              <BookOpen size={19} />
              Published results
            </span>
            <span className="mt-2 flex items-center justify-between font-semibold">
              View report cards <ChevronRight size={18} />
            </span>
          </button>
        </div>
      )}
      {view === "Fees" && payer && <FamilyStatement account={account} id={child.learner_id} />}
      {view === "Reports" && <GuardianReportList account={account} learner={child.learner_id} />}
    </section>
  );
}

function Home({ account }) {
  const cache = useQueryClient();
  const [choice, choose] = useState(null);
  const q = useFamily([account, "dashboard"], familyApi.dashboard);
  if (!q.isSuccess) return <FamilyStatus query={q} item="your family dashboard" />;
  const { term, children } = q.data;
  const child = choice ? children.find((c) => c.learner_id === choice) : children[0];
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="rounded-3xl border border-teal-100 bg-teal-50 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-bold text-teal-950">My family</h1>
          <button
            aria-label="Refresh family dashboard"
            className="rounded-full bg-white p-3 text-teal-800 shadow-sm"
            disabled={q.isFetching}
            onClick={() => cache.invalidateQueries({ queryKey: ["family", account] })}
          >
            <RefreshCw className={q.isFetching ? "animate-spin" : ""} size={18} />
          </button>
        </div>
        {term && (
          <p className="text-sm text-teal-900">
            {term.name} · {term.academic_year} · {day(term.starts_on)} – {day(term.ends_on)}
          </p>
        )}
        {children.length > 1 && (
          <div className="mt-4 flex gap-2 overflow-auto pb-1" role="group" aria-label="Choose child">
            {children.map((c) => (
              <button
                key={c.learner_id}
                aria-pressed={child === c}
                onClick={() => choose(c.learner_id)}
                className={
                  "shrink-0 rounded-2xl px-4 py-3 text-left text-sm font-semibold " +
                  (child === c ? "bg-teal-800 text-white" : "bg-white text-teal-950")
                }
              >
                {fullName(c)}
                <span className="block text-xs font-normal">{c.admission_number}</span>
              </button>
            ))}
          </div>
        )}
      </header>
      {child ? (
        <Child key={child.learner_id + ":" + child.can_view_fees} child={child} account={account} />
      ) : (
        <div className={panel}>
          <p role="status">
            {children.length
              ? "This child is no longer linked."
              : "No verified children are linked yet. Contact the school to verify your relationship."}
          </p>
          {children.length > 0 && (
            <button className="btn-secondary mt-3" onClick={() => choose(null)}>
              Show linked child
            </button>
          )}
        </div>
      )}
      <SchoolLinks />
    </div>
  );
}

export default function FamilyHome() {
  const { user } = useAuth();
  const account = user.id ?? user.email;
  return <Home key={account} account={account} />;
}
