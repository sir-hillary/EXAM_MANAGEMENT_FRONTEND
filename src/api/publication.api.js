import client from "./client";
const enc = encodeURIComponent;
export const publicationPath = ({ exam, division, term }) =>
  exam
    ? "/results/division/" + enc(exam) + "/publication"
    : "/results/term/" + enc(division) + "/" + enc(term) + "/publication";

const learners = "/results/guardian/learners";
const reports = (id) => learners + "/" + enc(id) + "/reports";
export const publicationApi = {
  review: (path, page, signal) =>
    client.get(path, { params: { page, limit: 6 }, signal }).then((r) => r.data),
  change: (path, input) => client.post(path, input).then((r) => r.data.data),
  learners: (signal) => client.get(learners, { signal }).then((r) => r.data.data),
  reports: (id, page, signal) =>
    client.get(reports(id), { params: { page, limit: 10 }, signal }).then((r) => r.data),
  async card(id, publication, signal) {
    const {
      data: { data },
    } = await client.get(reports(id) + "/" + enc(publication), { signal });
    if (
      !data?.current ||
      data.publication_id !== publication ||
      data.cards?.length !== 1 ||
      data.cards[0].learner_id !== id
    )
      throw Error("Published report unavailable.");
    return data;
  },
};
