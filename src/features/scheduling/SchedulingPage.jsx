import "./scheduling.css";
import { useSearchParams } from "react-router-dom";
import PageHeader from "../../components/ui/PageHeader";
import Tabs from "../../components/ui/Tabs.jsx";
import ClassTimetablesPanel from "./ClassTimetablesPanel.jsx";
import ExaminationSessionsPanel from "./ExaminationSessionsPanel.jsx";

const TABS = [
  { key: "timetables", label: "Class timetables" },
  { key: "calendar", label: "School calendar" },
  { key: "sessions", label: "Examination sessions" },
];

export default function SchedulingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  // The URL is the source of truth for the active tab, so browser
  // back/forward restores the tab the user was on.
  const requestedTab = searchParams.get("tab");
  const activeTab = TABS.some((tab) => tab.key === requestedTab) ? requestedTab : "timetables";

  // `replace` is intentional (Stage 2b decision): tab/filter changes do
  // not each add a browser-history entry; deep links still restore state.
  const changeTab = (key) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set("tab", key);
      return next;
    }, { replace: true });
  };

  return (
    <div className="schedule-home mx-auto max-w-7xl space-y-4">
      <PageHeader
        title="Scheduling"
        description="Plan weekly lessons and review upcoming exams. Session times use your browser’s local timezone."
      />
      <Tabs tabs={TABS} active={activeTab} onChange={changeTab} ariaLabel="Scheduling views" />
      <div role="tabpanel" id={`tabpanel-${activeTab}`} aria-labelledby={`tab-${activeTab}`}>
        {activeTab === "timetables" ? <ClassTimetablesPanel /> : <ExaminationSessionsPanel key={activeTab} calendar={activeTab === "calendar"} />}
      </div>
    </div>
  );
}
