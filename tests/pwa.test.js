import { createHash } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const read = (path) => readFileSync(new URL("../public/" + path, import.meta.url));
const origin = "https://school.example";
function worker(fetch) {
  const listeners = {};
  const self = {
    location: { origin },
    clients: { claim: async () => {} },
    addEventListener: (key, fn) => {
      listeners[key] = fn;
    },
  };
  runInNewContext(read("sw.js").toString(), { self, URL, Response, fetch });
  return (path, options = {}) => {
    let handled;
    listeners.fetch({
      request: {
        url: new URL(path, origin).href,
        method: "GET",
        mode: "navigate",
        destination: "document",
        ...options,
      },
      respondWith(response) {
        handled = response;
      },
    });
    return handled;
  };
}

test("standalone launch has a stable neutral entry and correctly sized icons", () => {
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.id, "/");
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"));
  for (const size of ["192x192", "512x512"])
    assert.ok(manifest.icons.some((icon) => icon.sizes === size && !icon.purpose));
  for (const icon of [...manifest.icons, { src: "/icons/school-180.png", sizes: "180x180" }]) {
    const png = read(icon.src.slice(1));
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(png.readUInt32BE(16) + "x" + png.readUInt32BE(20), icon.sizes);
  }
});
test("worker leaves API, media, frames, downloads, other origins and writes untouched", () => {
  const handle = worker(() => assert.fail("Unexpected fetch"));
  for (const path of [
    "/api",
    "/api/family/dashboard",
    "/api/auth/me",
    "/api/school/logo/test.png",
    "/icons/school-192.png",
    "https://other.example/",
  ])
    assert.equal(handle(path), undefined);
  for (const options of [
    { method: "POST" },
    { mode: "cors" },
    { destination: "iframe" },
    { destination: "" },
  ])
    assert.equal(handle("/family", options), undefined);
});
test("server responses including 401, 403 and 500 pass through unchanged", async () => {
  for (const status of [200, 401, 403, 500]) {
    const response = new Response("server response", { status });
    assert.equal(await worker(async () => response)("/family"), response);
  }
});
test("failed navigations get a generic uncached recovery page without URL or user information", async () => {
  const response = await worker(async () => {
    throw Error("secret");
  })("/activate-guardian?code=private");
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const html = await response.text();
  const code = html.match(/<script>([\s\S]+?)<\/script>/)[1];
  const digest = createHash("sha256").update(code).digest("base64");
  assert.ok(response.headers.get("content-security-policy").includes("script-src 'sha256-" + digest + "'"));
  assert.match(html, /Try again/);
  assert.doesNotMatch(html, /private|secret|activate-guardian/);
});
