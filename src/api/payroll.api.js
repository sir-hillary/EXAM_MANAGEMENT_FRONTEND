import client from "./client";
const root = "/payroll/";
const result = (response) => response.data.data;
export const payrollApi = {
  read: (path, params) => client.get(root + path, { params }).then(result),
  list: (path, page) => client.get(root + path, { params: { page, limit: 12 } }).then((r) => r.data),
  configure: (body) => client.put(root + "settings", body).then(result),
  salary: (id, body) => client.put(root + "staff/" + id + "/salary", body).then(result),
  preview: (month) => client.post(root + "preview", { month }).then(result),
  finalize: (body) => client.post(root + "runs", body).then(result),
  payment: (id, body) => client.post(root + "payslips/" + id + "/payment", body).then(result),
};
