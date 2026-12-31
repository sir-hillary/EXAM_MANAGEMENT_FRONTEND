// Optional, deployment-only step. Use a trusted public PNG from the school.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import process from "node:process";

const [dir, name, shortName, logo] = process.argv.slice(2);
if (!dir || !name?.trim() || !shortName?.trim() || !logo) {
  throw Error('Usage: node scripts/brand-pwa.mjs dist "School name" "Short name" school.png');
}
const manifestPath = join(dir, "manifest.webmanifest");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const html = readFileSync(join(dir, "index.html"), "utf8");
if (!html.includes("/assets/") || manifest.start_url !== "/") throw Error("Expected a built portal");
const input = readFileSync(logo);
if (
  input.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
  input.length > 524288 ||
  input.readUInt32BE(16) > 512 ||
  input.readUInt32BE(20) > 512
) {
  throw Error("Supply a public PNG up to 512 × 512 and 512 KiB.");
}

const tmp = mkdtempSync(join(tmpdir(), "school-icons-"));
try {
  const images = [180, 192, 512, "maskable"].map((size) => {
    const side = size === "maskable" ? 512 : size;
    const inner = Math.floor(side * (size === "maskable" ? 0.55 : 0.88));
    const output = join(tmp, size + ".png");
    execFileSync(
      "magick",
      [
        "-limit",
        "thread",
        "1",
        "png:" + resolve(logo) + "[0]",
        "-background",
        "white",
        "-alpha",
        "remove",
        "-resize",
        inner + "x" + inner,
        "-gravity",
        "center",
        "-extent",
        side + "x" + side,
        "-strip",
        "PNG24:" + output,
      ],
      { stdio: "inherit", timeout: 10000 },
    );
    return [join(dir, "icons", "school-" + size + ".png"), readFileSync(output)];
  });
  for (const [file, bytes] of images) writeFileSync(file, bytes);
  manifest.name = name.trim();
  manifest.short_name = shortName.trim();
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
