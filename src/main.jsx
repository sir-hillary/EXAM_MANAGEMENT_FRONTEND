import { registerWorker, watchInstallation } from "./pwa/install";
import ConnectionStatus from "./pwa/ConnectionStatus";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App.jsx";
import { Toaster } from "react-hot-toast";
import { ErrorBoundary } from "./components/ErrorBoundary.jsx";

const stopWatching = watchInstallation();
if (import.meta.hot) import.meta.hot.dispose(stopWatching);
if (import.meta.env.PROD) void registerWorker();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) => error?.status !== 429 && count < 1,
      staleTime: 30 * 1000, // data considered fresh for 30s
      refetchOnWindowFocus: false,
    },
    mutations: {
      // Fail offline writes immediately instead of resuming them on reconnect.
      networkMode: "always",
      retry: 0,
    },
  },
});


createRoot(document.getElementById("root")).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3500,
          style: { fontSize: "13px", maxWidth: "360px" },
          success: { iconTheme: { primary: "#16a34a", secondary: "#fff" } },
          error: { iconTheme: { primary: "#dc2626", secondary: "#fff" } },
        }}
      />
      <ErrorBoundary>
        <App />
        <ConnectionStatus />
      </ErrorBoundary>
    </QueryClientProvider>
  </StrictMode>,
);
