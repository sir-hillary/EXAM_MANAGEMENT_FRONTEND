import client from "./client";

const statement = (id) => "/family/learners/" + encodeURIComponent(id) + "/statement";

export const familyApi = {
  async dashboard(signal) {
    const {
      data: { data },
    } = await client.get("/family/dashboard", { signal });
    if (!Array.isArray(data?.children)) throw Error("Family details unavailable");
    return data;
  },
  async statement(id, page, signal) {
    const {
      data: { data },
    } = await client.get(statement(id), { params: { page, limit: 10 }, signal });
    if (
      data?.child?.learner_id !== id ||
      data.child.can_view_fees !== true ||
      !data.summary ||
      !Array.isArray(data.invoices) ||
      !Array.isArray(data.payments) ||
      data.pagination?.page !== page
    )
      throw Error("Statement unavailable");
    return data;
  },
  async print(id, signal) {
    const { data } = await client.get(statement(id) + "/print", { responseType: "text", signal });
    if (typeof data !== "string" || !/^<!doctype html>/i.test(data.trimStart()))
      throw Error("Statement unavailable");
    return data;
  },
};
