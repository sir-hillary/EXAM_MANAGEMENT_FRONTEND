import { createContext, useContext } from "react";

export const brandingKey = ["public-school-branding"];
export const defaults = {
  name: "School Management System",
  motto: null,
  primary_color: "#17365D",
  accent_color: "#D6A640",
};
export const SchoolContext = createContext(defaults);
export const useSchoolBrand = () => useContext(SchoolContext);
export const useSchoolName = () => useSchoolBrand().name;

const color = (value, fallback) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
export function publicLogo(path) {
  if (typeof path !== "string" || !/^\/api\/school\/logo\/[a-f0-9]{64}\.png$/.test(path)) return null;
  const base = new URL(import.meta.env?.VITE_API_URL || "/", window.location.origin);
  return new URL(path, base).href;
}
export function publicBrand(data) {
  const logo = publicLogo(data?.logo_url);
  return {
    ...(logo ? {logo} : {}),
    name: typeof data?.name === "string" && data.name.trim() || defaults.name,
    motto: typeof data?.motto === "string" && data.motto.trim() || null,
    primary_color: color(data?.primary_color, defaults.primary_color),
    accent_color: color(data?.accent_color, defaults.accent_color),
  };
}

// Retain the chosen hue while keeping dark surfaces and light lettering legible.
function shade(hex, light) {
  const rgb = hex.slice(1).match(/../g).map(c => parseInt(c, 16));
  const weights = [0.2126, 0.7152, 0.0722];
  for (let step = 0; step <= 20; step++) {
    const channels = rgb.map(c => Math.round(c + ((light ? 255 : 0) - c) * step / 20));
    const luminance = channels.reduce((total, c, i) => total + weights[i] *
      (c <= 10 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4), 0);
    if (light ? luminance >= 0.55 : luminance <= 0.065)
      return "#" + channels.map(c => c.toString(16).padStart(2, "0")).join("");
  }
}
export function palette(data) {
  const brand = publicBrand(data);
  return { surface: shade(brand.primary_color, false), highlight: shade(brand.accent_color, true) };
}
