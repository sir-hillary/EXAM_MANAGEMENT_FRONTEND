import client from "./client";

const root = "/school/settings";
const scales = root + "/grading-scales";
const unwrap = (response) => response.data.data;

const exams = (id) => root + "/divisions/" + encodeURIComponent(id) + "/examinations";

const setup = "/school/onboarding";
export const configurationApi = {
  operationalReadiness: () => client.get(setup + "/readiness").then(unwrap),
  onboarding: () => client.get(setup).then(unwrap),
  logo: (file, expected_revision) => client.put(setup+"/logo", file, {
    params:{expected_revision}, headers:{"Content-Type":"image/png"},
  }).then(unwrap),
  removeLogo: (expected_revision) => client.delete(setup+"/logo",{params:{expected_revision}}).then(unwrap),
  merchant: body => client.put(setup+"/mpesa",body).then(unwrap),
  complete: body => client.post(setup+"/complete",body).then(unwrap),
  identity: () => client.get("/school/identity").then(unwrap),
  adopt: (body) => client.post("/school/identity", body).then(unwrap),
  editIdentity: (body) => client.patch("/school/identity", body).then(unwrap),
  divisionExam: (id) => client.get(exams(id)).then(unwrap),
  saveDivisionExam: (id, body) => client.put(exams(id), body).then(unwrap),
  divisionVersions: (id, page) =>
    client.get(exams(id) + "/versions", { params: { page, limit: 10 } }).then((r) => r.data),
  divisionVersion: (id, version) => client.get(exams(id) + "/versions/" + version).then(unwrap),
  gradeMarks: (id, body) => client.post(exams(id) + "/preview", body).then(unwrap),
  read: () => client.get(root).then(unwrap),
  save: (body) => client.patch(root, body).then(unwrap),
  history: (page) => client.get(root + "/history", { params: { page, limit: 10 } }).then((r) => r.data),
  async scales() {
    const rows = [];
    for (let page = 1; ; page++) {
      const {
        data: { data, meta },
      } = await client.get(scales, { params: { page, limit: 100 } });
      rows.push(...data);
      if (page >= meta.total_pages || !data.length) return rows;
    }
  },
  scale: (id) => client.get(scales + "/" + id).then(unwrap),
  create: (body) => client.post(scales, body).then(unwrap),
  preview: (id, percentage) => client.post(scales + "/" + id + "/preview", { percentage }).then(unwrap),
};
