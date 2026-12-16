import client from "./client.js";

export const learnerPortalApi = {
  me: () => client.get("/identity/learners/me").then((response) => response.data),
  guardianMe: () => client.get("/identity/guardians/me").then((response) => response.data),
  guardianLearners: (params) => client.get(
    "/identity/guardians/me/learners",
    { params },
  ).then((response) => response.data),
  published: (learnerId, page) => client.get(
    `/results/learners/${encodeURIComponent(learnerId)}/published`,
    { params: { page, limit: 20 } },
  ).then((response) => response.data),
};
