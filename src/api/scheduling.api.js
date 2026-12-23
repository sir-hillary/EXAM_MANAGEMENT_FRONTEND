import client from "./client.js";

const encode = (value) => encodeURIComponent(value);

// Lists keep the response body for pagination. Detail reads return the
// record inside { data }. Mutations keep the controller response body.
const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ""),
  );

const get = (path, params) =>
  client.get(path, { params: cleanParams(params) }).then((response) => response.data);
const getDetail = (path) => get(path).then((body) => body.data);
const post = (path, body) => client.post(path, body).then((response) => response.data);
const patch = (path, body) => client.patch(path, body).then((response) => response.data);
const del = (path) => client.delete(path).then((response) => response.data);

const timetable = (id) => `/scheduling/timetables/${encode(id)}`;
const session = (id) => `/scheduling/examination-sessions/${encode(id)}`;

export const schedulingApi = {
  classes: (params) => get("/scheduling/classes", params),
  timetables: (params) => get("/scheduling/timetables", params),
  timetable: (id) => getDetail(timetable(id)),
  timetableEntries: (id, params) => get(`${timetable(id)}/entries`, params),
  timetableConflicts: (id) => getDetail(`${timetable(id)}/conflicts`),
  timetableCoverage: (id) => getDetail(`${timetable(id)}/coverage`),
  timetablePalette: (id) => getDetail(`${timetable(id)}/palette`),
  sessions: (params) => get("/scheduling/examination-sessions", params),
  session: (id) => getDetail(session(id)),

  // Class timetable administration (Stage 2c).
  createTimetable: (body) => post("/scheduling/timetables", body),
  updateTimetable: (id, body) => patch(timetable(id), body),
  saveTimetableEntry: (id, body) => post(`${timetable(id)}/entries`, body),
  deleteTimetableEntry: (id, entryId) => del(`${timetable(id)}/entries/${encode(entryId)}`),
  publishTimetable: (id, body = {}) => post(`${timetable(id)}/publish`, body),
  reopenTimetable: (id, body) => post(`${timetable(id)}/reopen`, body),

  saveTimetableRequirement: (id, allocationId, body) =>
    client.put(`${timetable(id)}/requirements/${encode(allocationId)}`, body).then((response) => response.data),
  removeTimetableRequirement: (id, allocationId, expectedRevision) =>
    client.delete(`${timetable(id)}/requirements/${encode(allocationId)}`, {
      params: { expected_revision: expectedRevision },
    }).then((response) => response.data),
  previewTimetableEntries: (id, body) => post(`${timetable(id)}/entries/preview`, body),
  batchTimetableEntries: (id, body) => post(`${timetable(id)}/entries/batch`, body),
};
