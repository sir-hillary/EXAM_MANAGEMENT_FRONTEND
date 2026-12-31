import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../context/AuthContext";
import { directory, readAccounting } from "../../api/accounting.api";
import { minor } from "../payroll/model";

export function useAccounting(path, params, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["accounting", user.id, path, params],
    gcTime: 0,
    retry: false,
    enabled,
    queryFn: () => (path.startsWith("options/") ? directory(path.slice(8)) : readAccounting(path, params)),
  });
}
export function nairobiDate() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export function requestFor({ action, row, status }, form) {
  const data = Object.fromEntries([...form].map(([k, v]) => [k, v.trim()]));
  if ("amount" in data) {
    if (!/^\d+(\.\d{1,2})?$/.test(data.amount))
      throw new RangeError("Enter KES with up to two decimal places.");
    data.amount = minor(data.amount);
    const max = action === "budgets" ? Number.MAX_SAFE_INTEGER : 2147483647;
    if (!Number.isSafeInteger(data.amount) || data.amount < 1 || data.amount > max)
      throw new RangeError("Enter a positive amount within the allowed range.");
  }
  if (["categories", "suppliers", "budgets"].includes(action)) {
    if (row) data.expected_revision = row.revision;
    if (action !== "budgets" && row) data.is_active = data.is_active === "true";
    if (action === "suppliers") {
      data.email = data.email || null;
      data.phone = data.phone || null;
    }
    return { path: row ? action + "/" + row.id : action, edit: !!row, body: data };
  }
  if (action === "vouchers") {
    if (!data.supplier_id) delete data.supplier_id;
    return { path: action, body: data };
  }
  if (action === "transfer") return { path: "petty-cash/transfers", body: { ...data, kind: status } };
  if (action === "decision") data.status = status;
  return { path: "vouchers/" + row.id + "/" + action, body: data };
}
