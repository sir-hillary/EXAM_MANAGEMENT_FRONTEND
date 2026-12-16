import client from "./client.js";

const scope = (exam, classId) =>
  `/results/examinations/${encodeURIComponent(exam)}/classes/${encodeURIComponent(classId)}`;

export const examinationResultsApi = {
  readiness: (exam, classId) => client.get(`${scope(exam, classId)}/readiness`).then((r) => r.data),
  subjectResults: (exam, classId, subject, page) =>
    client.get(`${scope(exam, classId)}/subjects/${encodeURIComponent(subject)}`, { params: { page, limit: 20 } }).then((r) => r.data),
  overallResults: (exam, classId, page) =>
    client.get(`${scope(exam, classId)}/overall`, { params: { page, limit: 20 } }).then((r) => r.data),
  calculateSubjects: (exam, classId) => client.post(`${scope(exam, classId)}/subjects/calculate`, {}).then((r) => r.data),
  calculateOverall: (exam, classId) => client.post(`${scope(exam, classId)}/overall/calculate`, {}).then((r) => r.data),
  calculateOverallLearner: (exam, classId, learner) =>
    client.post(`${scope(exam, classId)}/overall/learners/${encodeURIComponent(learner)}/calculate`, {}).then((r) => r.data),
  calculateSubject: (exam, classId, subject, learner) =>
    client.post(`${scope(exam, classId)}/subjects/${encodeURIComponent(subject)}/learners/${encodeURIComponent(learner)}/calculate`, {}).then((r) => r.data),
  transition: (exam, classId, record, action, reason) =>
    client.post(`${scope(exam, classId)}/records/${encodeURIComponent(record)}/${action}`, action === "reopen" ? { reason } : {}).then((r) => r.data),
  history: (exam, classId, record, kind, page) =>
    client.get(`${scope(exam, classId)}/records/${encodeURIComponent(record)}/${kind}`, { params: { page, limit: 20 } }).then((r) => r.data),
};
