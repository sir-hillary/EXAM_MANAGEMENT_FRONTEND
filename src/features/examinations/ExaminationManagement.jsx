import { useState } from "react";
import { useQuery, useQueries } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { CalendarDays, Plus, Search } from "lucide-react";
import DataTable from "../../components/ui/DataTable.jsx";
import { ErrorMessage, Pagination } from "../academic/AcademicCommon.jsx";
import { academicApi } from "../../api/academic.api.js";
import { examinationsApi } from "../../api/examinations.api.js";
import { SearchablePicker, ExaminationForm, StatusBadge } from "./ExaminationControls.jsx";
import { PAGE_SIZE, rowsOf, shortId } from "./examinationUtils.js";

export default function ExaminationManagement() {
  const navigate = useNavigate();
  const [pageNumber, setPageNumber] = useState(1);
  const [search, setSearch] = useState("");
  const [yearId, setYearId] = useState("");
  const [termId, setTermId] = useState("");
  const [status, setStatus] = useState("");
  const [formRecord, setFormRecord] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const params = {
    page: pageNumber, limit: PAGE_SIZE, ...(search ? { search } : {}),
    ...(yearId ? { academic_year_id: yearId } : {}),
    ...(termId ? { term_id: termId } : {}),
    ...(status ? { status } : {}),
  };
  const query = useQuery({
    queryKey: ["examinations", "list", pageNumber, search, yearId, termId, status],
    queryFn: () => examinationsApi.list(params),
  });
  const exams = rowsOf(query.data);
  const yearIds = [...new Set(exams.map((exam) => exam.academic_year_id))];
  const termIds = [...new Set(exams.map((exam) => exam.term_id))];
  const yearQueries = useQueries({ queries: yearIds.map((id) => ({
    queryKey: ["academic", "year", id], queryFn: () => academicApi.year(id),
  })) });
  const termQueries = useQueries({ queries: termIds.map((id) => ({
    queryKey: ["academic", "term", id], queryFn: () => academicApi.term(id),
  })) });
  const yearNames = new Map(yearIds.map((id, index) => [id, yearQueries[index]?.data?.data]));
  const termNames = new Map(termIds.map((id, index) => [id, termQueries[index]?.data?.data]));
  const columns = [
    { key: "title", header: "Examination", render: (row) => <span className="font-semibold text-slate-900">{row.title}</span> },
    { key: "period", header: "Academic period", render: (row) => {
      const year = yearNames.get(row.academic_year_id);
      const term = termNames.get(row.term_id);
      return <span>{year?.name || `Year ${shortId(row.academic_year_id)}`} · {term?.name || `Term ${shortId(row.term_id)}`}</span>;
    } },
    { key: "date_range", header: "Dates", render: (row) => `${row.starts_on || "Unscheduled"} – ${row.ends_on || "Unscheduled"}` },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
  ];
  return (
    <main className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Examination management</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">Create examinations, configure participating classes and assessment structures, and manage the examination lifecycle.</p>
        </div>
        <button className="btn-primary inline-flex items-center gap-2" onClick={() => { setFormRecord(null); setFormOpen(true); }}>
          <Plus size={16} aria-hidden="true" /> Create examination
        </button>
      </header>

      <section aria-label="Filter examinations" className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2 xl:grid-cols-4">
        <label className="block text-sm font-medium text-slate-700">
          Search examinations
          <span className="relative mt-1 block">
            <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input-field pl-9" maxLength={120} value={search} onChange={(event) => { setSearch(event.target.value); setPageNumber(1); }} />
          </span>
        </label>
        <div>
          <SearchablePicker label="Academic year filter" value={yearId} queryKey="filter-years"
            load={(pickerParams) => academicApi.years(pickerParams)}
            textOf={(item) => `${item.code} · ${item.name}`}
            onChange={(value) => { setYearId(value); setTermId(""); setPageNumber(1); }} />
          {yearId && <button className="mt-1 text-xs text-blue-800 underline" onClick={() => { setYearId(""); setTermId(""); setPageNumber(1); }}>Clear year filter</button>}
        </div>
        <div>
          <SearchablePicker label="Term filter" value={termId} enabled={Boolean(yearId)}
            queryKey={["filter-terms", yearId]} load={(pickerParams) => academicApi.terms(yearId, pickerParams)}
            textOf={(item) => `${item.name} · ${item.starts_on} to ${item.ends_on}`}
            onChange={(value) => { setTermId(value); setPageNumber(1); }} />
          {!yearId && <p className="mt-1 text-xs text-slate-500">Choose a year to filter by term.</p>}
          {termId && <button className="mt-1 text-xs text-blue-800 underline" onClick={() => { setTermId(""); setPageNumber(1); }}>Clear term filter</button>}
        </div>
        <label className="block text-sm font-medium text-slate-700">Status
          <select className="input-field mt-1" value={status} onChange={(event) => { setStatus(event.target.value); setPageNumber(1); }}>
            <option value="">All statuses</option>
            {["DRAFT", "ACTIVE", "CLOSED"].map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm text-slate-600"><CalendarDays size={16} aria-hidden="true" /> Examination records are loaded from the backend; no sample statistics are used.</div>
        {query.isLoading && <p role="status" className="rounded-lg bg-white p-6 text-slate-600">Loading examinations…</p>}
        <ErrorMessage error={query.error} />
        {query.isSuccess && <>
          <DataTable data={exams} columns={columns} emptyMessage="No examinations match these filters."
            actions={(row) => <button className="btn-secondary" onClick={() => navigate(`/examinations/${row.id}`)}>Manage</button>} />
          <Pagination meta={query.data.meta} page={pageNumber} setPage={setPageNumber} />
        </>}
      </section>
      {formOpen && <ExaminationForm record={formRecord} onClose={() => setFormOpen(false)} />}
    </main>
  );
}

