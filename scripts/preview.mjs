import process from "node:process";
import { existsSync } from "node:fs";
import { preview } from "vite";

if (!existsSync("dist/index.html")) {
  console.error("Run npm run build before starting the school app preview.");
  process.exitCode = 1;
} else {
  try {
    const server = await preview();
    server.printUrls();
  } catch (error) {
    if (error.code !== "EADDRINUSE" && !error.message.includes("Port 5173 is already in use")) throw error;
    console.error(
      "Port 5173 is busy. Stop the frontend in its terminal with Ctrl+C, then run npm run preview:pwa again. Keep the backend running.",
    );
    process.exitCode = 1;
  }
}
