import client from "./client";

export async function loadReportCards(result, historical, classId, learnerId, signal) {
  const s = result.snapshot;
  const exam = result.examination_id ?? s.examination_id;
  const scope = exam
    ? "division/" + encodeURIComponent(exam)
    : "term/" + encodeURIComponent(s.division_id) + "/" + encodeURIComponent(s.term_id);
  const roster = new Set(
    s.learners
      .filter((l) => l.class_id === classId && (!learnerId || l.learner_id === learnerId))
      .map((l) => l.learner_id),
  );
  if (!roster.size) throw Error("No learners in this class.");
  const total = roster.size;
  const cards = [];
  let report;
  const limit = 50;
  for (let page = 1; page <= Math.ceil(total / limit); page++) {
    const params = {
      ...(learnerId ? { learner_id: learnerId } : { class_id: classId }),
      page,
      limit,
      ...(historical ? { version: result.version } : {}),
    };
    const {
      data: { data, meta },
    } = await client.get("/results/" + scope + "/report-cards", { params, signal });
    if (
      data.version !== result.version ||
      (!historical && !data.current) ||
      data.class_id !== classId ||
      (exam
        ? data.examination_id !== exam
        : data.term_id !== s.term_id || data.division_id !== s.division_id) ||
      meta.page !== page ||
      meta.total !== total ||
      (report &&
        (report.settings_revision !== data.settings_revision ||
          report.current !== data.current ||
          JSON.stringify(report.branding) !== JSON.stringify(data.branding)))
    ) {
      throw Error("Results or school details changed. Refresh results before printing.");
    }
    for (const card of data.cards) {
      if (!roster.delete(card.learner_id))
        throw Error("Unexpected learner in report batch. Refresh results.");
      cards.push(card);
    }
    report = data;
  }
  if (roster.size) throw Error("Incomplete report batch. Try loading it again.");
  return { ...report, cards };
}
