// Match the backend's primary role order, independent of SQL result order.
const priority = ["admin", "teacher", "staff", "learner", "parent"];
const sorted = values => [...new Set(values)].sort();

export function liveIdentity(account, access) {
  if (!account || access?.account_id !== account.id || !Array.isArray(access.identity_roles) ||
      !Array.isArray(access.school_permissions) || !Array.isArray(access.grants)) return null;
  const roles = sorted(access.identity_roles);
  const role = priority.find(item => roles.includes(item));
  if (!role || roles.includes("admin") !== access.school_permissions.includes("access.manage")) return null;
  return { ...account, role, roles };
}

// Ignore response ordering, timestamps and labels. A scope change matters even
// when the role and permission names are unchanged.
export function accessSignature(access) {
  const grants = access.grants.filter(g => !g.revoked_at).map(g =>
    JSON.stringify([g.role_code, g.scope_id, sorted(g.permissions ?? [])]));
  return JSON.stringify([access.account_id, sorted(access.identity_roles),
    sorted(access.school_permissions), sorted(grants)]);
}
