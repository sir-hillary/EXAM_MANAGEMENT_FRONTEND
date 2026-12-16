import client from "./client.js";

const encode = (value) => encodeURIComponent(value);

// Same convention as the other feature wrappers: drop undefined/null/empty
// query values, preserve backend parameter names verbatim, and unwrap the
// `{ data }` / `{ data, meta }` envelope via `.then(r => r.data)` so list
// pagination metadata (`meta.total_pages` etc.) is preserved.
// Mutations return the unwrapped `{ data }` payload (or `{ message }` for
// deletions, matching the backend controller responses).
const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ""),
  );

const get = (path, params) =>
  client.get(path, { params: cleanParams(params) }).then((response) => response.data);
const post = (path, body) => client.post(path, body).then((response) => response.data);
const patch = (path, body) => client.patch(path, body).then((response) => response.data);
const del = (path) => client.delete(path).then((response) => response.data);

const timetable = (id) => `/scheduling/timetables/${encode(id)}`;
const session = (id) => `/scheduling/examination-sessions/${encode(id)}`;

export const schedulingApi = {
  classes: (params) => get("/scheduling/classes", params),
  timetables: (params) => get("/scheduling/timetables", params),
  timetable: (id) => get(timetable(id)),
  timetableEntries: (id, params) => get(`${timetable(id)}/entries`, params),
  timetableConflicts: (id) => get(`${timetable(id)}/conflicts`),
  sessions: (params) => get("/scheduling/examination-sessions", params),
  session: (id) => get(session(id)),

  // Class timetable administration (Stage 2c).
  createTimetable: (body) => post("/scheduling/timetables", body),
  updateTimetable: (id, body) => patch(timetable(id), body),
  saveTimetableEntry: (id, body) => post(`${timetable(id)}/entries`, body),
  deleteTimetableEntry: (id, entryId) => del(`${timetable(id)}/entries/${encode(entryId)}`),
  publishTimetable: (id) => post(`${timetable(id)}/publish`, {}),
  reopenTimetable: (id, body) => post(`${timetable(id)}/reopen`, body),
};
