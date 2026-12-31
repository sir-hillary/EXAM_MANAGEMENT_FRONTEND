import test from "node:test";
import assert from "node:assert/strict";
import { retryDeadline, waitLabel } from "../src/api/retry.js";

test("parses Retry-After and uses endpoint-specific fallback windows", () => {
  const now = Date.UTC(2026,1,1);
  assert.equal(retryDeadline({"retry-after":"12"}, "/", now),now+12000);
  assert.equal(retryDeadline({"Retry-After":new Date(now+7000).toUTCString()}, "/", now),now+7000);
  assert.equal(retryDeadline({"retry-after":"bad"}, "/auth/login", now),now+900000);
  assert.equal(retryDeadline(undefined, "/auth/staff-invitations/accept", now),now+900000);
  assert.equal(retryDeadline(undefined,"/access/me",now),now+60000);
  assert.equal(waitLabel(75),"1m 15s");
});
