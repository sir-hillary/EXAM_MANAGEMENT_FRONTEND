import { useAuth } from "./context/AuthContext";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { brandingKey, defaults, palette, publicBrand, SchoolContext } from "./schoolConfig";

async function loadBrand({ signal }) {
  // Public, including before login. Avoid sending the session token or triggering logout.
  const base = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
  const response = await fetch(base + "/school/branding", { signal, credentials: "omit" });
  if (!response.ok) throw Error("School branding unavailable");
  const { data } = await response.json();
  if (!data?.name) throw Error("Missing school branding");
  return publicBrand(data);
}

export default function SchoolBranding({ children }) {
  const { user } = useAuth();
  const { data = defaults } = useQuery({
    queryKey: [...brandingKey, user?.id], queryFn: loadBrand, retry: 1, refetchOnWindowFocus: true,
  });
  useEffect(() => {
    const previous = document.title;
    document.title = data.name === defaults.name ? data.name : data.name + " · School Management";
    const { surface, highlight } = palette(data);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", surface);
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute("content", data.name === defaults.name ? "School" : data.name);
    document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute("href", data.logo || "/icons/school-180.png");
    const root = document.documentElement.style;
    const tokens = {
      "--color-navy-900": surface,
      "--color-navy-950": surface,
      "--color-gold": highlight,
      "--school-accent": data.accent_color,
    };
    for (const [name, value] of Object.entries(tokens)) root.setProperty(name, value);
    return () => {
      document.title = previous;
      for (const name of Object.keys(tokens)) root.removeProperty(name);
    };
  }, [data]);
  return <SchoolContext.Provider value={data}>{children}</SchoolContext.Provider>;
}
