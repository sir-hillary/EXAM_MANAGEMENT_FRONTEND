import { useSyncExternalStore } from "react";

let pending;
let state = "manual";
const listeners = new Set();
const subscribe = (callback) => {
  listeners.add(callback);
  return () => listeners.delete(callback);
};
function publish(next) {
  state = next;
  for (const notify of listeners) notify();
}

export function useInstallState() {
  return useSyncExternalStore(subscribe, () => state);
}

// Capture the browser's one-use invitation even if the Account page is opened later.
export function watchInstallation() {
  const display = window.matchMedia?.("(display-mode: standalone)");
  const standalone = () => display?.matches || navigator.standalone === true;
  function installed() {
    pending = undefined;
    publish("installed");
  }
  function change() {
    if (standalone()) installed();
    else if (state === "installed") publish("manual");
  }
  function offer(event) {
    if (standalone() || typeof event.prompt !== "function") return;
    event.preventDefault();
    pending = event;
    publish("available");
  }
  change();
  display?.addEventListener?.("change", change);
  window.addEventListener("beforeinstallprompt", offer);
  window.addEventListener("appinstalled", installed);
  return () => {
    display?.removeEventListener?.("change", change);
    window.removeEventListener("beforeinstallprompt", offer);
    window.removeEventListener("appinstalled", installed);
    pending = undefined;
    publish("manual");
  };
}

export async function install() {
  if (!pending) return;
  const event = pending;
  pending = undefined;
  publish("prompting");
  try {
    const choice = (await event.prompt()) ?? (await event.userChoice);
    if (state === "prompting") publish(choice?.outcome === "accepted" ? "accepted" : "manual");
  } catch {
    if (state === "prompting") publish("failed");
  }
}

export async function registerWorker() {
  if (!window.isSecureContext || !navigator.serviceWorker) return;
  try {
    await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  } catch {
    // Keep ordinary web access available if the browser blocks workers.
    console.warn("The school portal offline screen is unavailable.");
  }
}
