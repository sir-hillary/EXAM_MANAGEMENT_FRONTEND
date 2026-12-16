import client from "./client.js";

const encode = (value) => encodeURIComponent(value);
const get = (path, params) =>
  client.get(path, { params }).then((response) => response.data);
const post = (path, body = {}) =>
  client.post(path, body).then((response) => response.data);

const paper = (examinationId, classId, subjectId, paperId) =>
  `/assessments/examinations/${encode(examinationId)}/classes/${encode(classId)}/subjects/${encode(subjectId)}/papers/${encode(paperId)}`;
const paperStatus = (examinationId, classId, paperId) =>
  `/assessments/examinations/${encode(examinationId)}/classes/${encode(classId)}/papers/${encode(paperId)}`;

export const assessmentsApi = {
  assignedPapers: (params) => get("/assessments/assigned-papers", params),
  schoolPapers: (params) => get("/assessments", params),
  roster: (examinationId, classId, subjectId, paperId, params) =>
    get(`${paper(examinationId, classId, subjectId, paperId)}/roster`, params),
  saveDraft: (examinationId, classId, subjectId, paperId, learnerId, body) =>
    post(
      `${paper(examinationId, classId, subjectId, paperId)}/learners/${encode(learnerId)}`,
      body,
    ),
  saveBatch: (examinationId, classId, subjectId, paperId, body) =>
    post(`${paper(examinationId, classId, subjectId, paperId)}/batch`, body),
  submitPaper: (examinationId, classId, subjectId, paperId) =>
    post(`${paper(examinationId, classId, subjectId, paperId)}/submit`),
  reopenPaper: (examinationId, classId, paperId, body) =>
    post(`${paperStatus(examinationId, classId, paperId)}/reopen`, body),
  status: (examinationId, classId, paperId) =>
    get(`${paperStatus(examinationId, classId, paperId)}/status`),
  submissionHistory: (examinationId, classId, paperId) =>
    get(`${paperStatus(examinationId, classId, paperId)}/history`),
  assessmentHistory: (examinationId, classId, paperId, learnerId, params) =>
    get(
      `${paperStatus(examinationId, classId, paperId)}/learners/${encode(learnerId)}/history`,
      params,
    ),
};
