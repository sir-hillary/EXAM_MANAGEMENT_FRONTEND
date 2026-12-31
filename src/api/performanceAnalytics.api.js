import client from "./client";
import { allPages } from "./examinationTemplates.api";
import { divisionExams } from "./divisionExams.api";

const enc = encodeURIComponent;
export function analyticsFor(result, historical) {
  const s = result.snapshot,
    exam = result.examination_id ?? s.examination_id;
  const path =
    "/results/" +
    (exam ? "division/" + enc(exam) : "term/" + enc(s.division_id) + "/" + enc(s.term_id)) +
    "/analytics";
  function check(r) {
    if (
      r.version !== result.version ||
      (!historical && !r.current) ||
      (exam ? r.examination_id !== exam : r.division_id !== s.division_id || r.term_id !== s.term_id)
    )
      throw Error("Results changed. Close analytics and refresh the results.");
  }
  return {
    path,
    exam,
    async summary(signal) {
      const {
        data: { data },
      } = await client.get(path, { params: historical ? { version: result.version } : {}, signal });
      check(data.result);
      return data;
    },
    async sheet(class_id, signal) {
      const roster = new Set(s.learners.filter((l) => l.class_id === class_id).map((l) => l.learner_id));
      const total = roster.size,
        learners = [];
      let sheet;
      for (let page = 1; page <= Math.max(1, Math.ceil(total / 100)); page++) {
        const {
          data: { data, meta },
        } = await client.get(path + "/class-sheet", {
          params: { class_id, version: result.version, page, limit: 100 },
          signal,
        });
        check(data.result);
        if (
          data.class_id !== class_id ||
          meta.page !== page ||
          meta.total !== total ||
          data.summary.learner_count !== total
        )
          throw Error("Class roster changed. Refresh the results.");
        for (const l of data.learners) {
          if (l.class_id !== class_id || !roster.delete(l.learner_id))
            throw Error("Unexpected learner in class sheet.");
          learners.push(l);
        }
        sheet = data;
      }
      if (roster.size) throw Error("Incomplete class sheet. Retry before printing.");
      return { ...sheet, learners };
    },
    async choices() {
      const choices = await allPages(divisionExams.list, { division_id: s.division_id });
      return choices
        .filter(
          (e) =>
            e.examination_id !== exam &&
            e.academic_year_id === s.academic_year_id &&
            e.configuration_id === s.configuration_id &&
            e.status === "ACTIVE",
        )
        .sort((a, b) => a.starts_on.localeCompare(b.starts_on));
    },
    async compare(ids, filters, page, signal) {
      const params = new URLSearchParams({ ...filters, page, limit: 20 });
      ids.forEach((id) => params.append("compare_id", id));
      const { data } = await client.get(path + "/compare", { params, signal });
      const exams = data.data.exams;
      check(exams[0]);
      if (
        exams.length !== ids.length + 1 ||
        ids.some((id, i) => exams[i + 1].examination_id !== id || !exams[i + 1].current)
      )
        throw Error("Comparison changed. Select exams again.");
      return data;
    },
  };
}
