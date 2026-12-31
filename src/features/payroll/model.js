import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../context/AuthContext";
import { hrOptions } from "../../api/hr.api";
import { payrollApi } from "../../api/payroll.api";

export function usePayroll(path, params, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["payroll", user.id, path, params],
    enabled,
    retry: false,
    gcTime: 0,
    queryFn: () =>
      path.startsWith("hr/")
        ? hrOptions(path.slice(3))
        : params?.page
          ? payrollApi.list(path, params.page)
          : payrollApi.read(path, params),
  });
}
export function decimal(value) {
  if (value == null) return "";
  const digits = String(value).replace("-", "").padStart(3, "0");
  return (String(value).startsWith("-") ? "-" : "") + digits.slice(0, -2) + "." + digits.slice(-2);
}
export function kes(value) {
  const [whole, fraction] = decimal(value).split(".");
  return "KES " + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + fraction;
}
export function minor(value) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) throw new Error("Enter an amount with up to two decimal places.");
  const [whole, fraction = ""] = value.split(".");
  return Number(whole + fraction.padEnd(2, "0"));
}
export function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
