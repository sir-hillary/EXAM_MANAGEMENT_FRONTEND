import { afterEach, it, expect, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SchoolContext } from "../src/schoolConfig";
import { watchInstallation, registerWorker } from "../src/pwa/install";
import InstallApp from "../src/pwa/InstallApp";
import ConnectionStatus from "../src/pwa/ConnectionStatus";

let stop;
afterEach(() => {
  cleanup();
  stop?.();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function offer(outcome) {
  const event = new Event("beforeinstallprompt", { cancelable: true });
  event.prompt = vi.fn().mockResolvedValue({ outcome });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
}
it("retains an early install prompt until a user requests installation and consumes it once", async () => {
  stop = watchInstallation();
  const event = offer("accepted");
  expect(event.defaultPrevented).toBe(true);
  render(
    <SchoolContext.Provider value={{ name: "Test Academy" }}>
      <InstallApp />
    </SchoolContext.Provider>,
  );
  expect(screen.getByText("Test Academy")).toBeTruthy();
  expect(event.prompt).not.toHaveBeenCalled();
  await userEvent.setup().click(screen.getByText("Install app"));
  expect(event.prompt).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("status").textContent).toContain("requested");
  act(() => {
    window.dispatchEvent(new Event("appinstalled"));
  });
  expect(screen.queryByText("School app")).toBeNull();
});
it("offers manual installation after dismissal or a failed prompt", async () => {
  stop = watchInstallation();
  render(<InstallApp />);
  const user = userEvent.setup();
  expect(screen.getByText("How to install")).toBeTruthy();
  offer("dismissed");
  await user.click(screen.getByText("Install app"));
  expect(screen.getByText("How to install")).toBeTruthy();
  offer("accepted").prompt.mockRejectedValueOnce(Error("blocked"));
  await user.click(screen.getByText("Install app"));
  expect(screen.getByText("How to install").closest("details").open).toBe(true);
});
it("hides install instructions when launched standalone", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  stop = watchInstallation();
  render(<InstallApp />);
  expect(screen.queryByText("School app")).toBeNull();
});
it("registers the root worker only in a secure context", async () => {
  const register = vi.fn();
  vi.stubGlobal("navigator", { serviceWorker: { register } });
  vi.stubGlobal("isSecureContext", false);
  await registerWorker();
  expect(register).not.toHaveBeenCalled();
  vi.stubGlobal("isSecureContext", true);
  await registerWorker();
  expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/", updateViaCache: "none" });
});
it("warns while disconnected and requests a live permission check when back online", async () => {
  const refresh = vi.fn();
  window.addEventListener("refresh-access", refresh, { once: true });
  render(<ConnectionStatus />);
  act(() => {
    window.dispatchEvent(new Event("offline"));
  });
  expect(screen.getByRole("status").textContent).toContain("offline");
  act(() => {
    window.dispatchEvent(new Event("online"));
  });
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  expect(refresh).toHaveBeenCalledTimes(1);
});
