import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import SchoolBranding from "../src/SchoolBranding";
import AuthPage from "../src/pages/auth/AuthPage";
import { brandingKey, palette, publicBrand, defaults } from "../src/schoolConfig";

vi.mock("../src/context/AuthContext", () => ({ useAuth: () => ({}) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("uses only public branding before login and refreshes the title and both layouts", async () => {
  const client = new QueryClient();
  const data = { name: "Valley School", motto: "Grow together", primary_color: "#172433", accent_color: "#F5DAA2" };
  const request = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data }) });
  vi.stubGlobal("fetch", request);
  render(<QueryClientProvider client={client}><MemoryRouter><SchoolBranding><AuthPage /></SchoolBranding></MemoryRouter></QueryClientProvider>);
  expect(screen.getByRole("button", { name: /sign in/i })).toBeTruthy();
  await waitFor(() => expect(document.title).toBe("Valley School · School Management"));
  expect(screen.getAllByText(data.motto)).toHaveLength(2);
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(expect.stringMatching(/\/school\/branding$/), expect.objectContaining({ credentials: "omit" }));
  expect(document.documentElement.style.getPropertyValue("--school-accent")).toBe(data.accent_color);
  request.mockResolvedValue({ ok: true, json: async () => ({ data: defaults }) });
  await client.invalidateQueries({ queryKey: brandingKey });
  await waitFor(() => expect(document.title).toBe(defaults.name));
  expect(screen.queryByText(data.motto)).toBeNull();
});
it("discards private fields and unsafe colors and adjusts low-contrast pairings", () => {
  expect(publicBrand({ primary_color: "url(other)", logo_key: "private", phone: "001" })).toEqual(defaults);
  const colors = palette({ primary_color: "#FFFFFF", accent_color: "#000000" });
  expect(colors.surface).not.toBe("#ffffff");
  expect(colors.highlight).not.toBe("#000000");
});

it("accepts only the backend public logo path", () => {
  const path = "/api/school/logo/" + "a".repeat(64) + ".png";
  expect(new URL(publicBrand({logo_url:path}).logo).pathname).toBe(path);
  for (const logo_url of ["https://other.example"+path,"//other.example"+path,path+"?secret","school/private.png"])
    expect(publicBrand({logo_url}).logo).toBeUndefined();
});
