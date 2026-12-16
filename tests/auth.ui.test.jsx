import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Link, MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import AuthPage from "../src/pages/auth/AuthPage.jsx";
import ProtectedRoute from "../src/components/ProtectedRoute.jsx";
import { AuthProvider, useAuth } from "../src/context/AuthContext.jsx";
import { authApi } from "../src/api";

vi.mock("../src/api", () => ({
  authApi: {
    login: vi.fn(),
    getMe: vi.fn(),
    changePassword: vi.fn(),
  },
}));

const administrator = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "admin@example.test",
  display_name: "School Administrator",
  role: "admin",
  roles: ["admin"],
  is_active: true,
};

function ProtectedDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <main>
      <h1>Administrator dashboard</h1>
      <p>{user.display_name}</p>
      <button onClick={handleLogout}>Log out</button>
    </main>
  );
}

function TestApplication({ initialPath = "/dashboard" }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AuthProvider>
          <Routes>
            <Route
              path="/login"
              element={
                <>
                  <AuthPage />
                  <Link to="/dashboard">Open administrator dashboard</Link>
                </>
              }
            />
            <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
              <Route path="/dashboard" element={<ProtectedDashboard />} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("canonical frontend authentication flow", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    authApi.getMe.mockResolvedValue({ data: administrator });
  });

  afterEach(() => {
    cleanup();
  });

  it("logs in, allows the administrator route, then logs out and blocks that route", async () => {
    const user = userEvent.setup();
    authApi.login.mockResolvedValue({ data: administrator, token: "signed-token" });
    render(<TestApplication />);

    await user.type(screen.getByLabelText("Email address"), administrator.email);
    await user.type(screen.getByLabelText("Password"), "AdminPassword9");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Administrator dashboard" })).toBeTruthy();
    expect(authApi.login).toHaveBeenCalledWith({
      email: administrator.email,
      password: "AdminPassword9",
    });
    expect(localStorage.getItem("token")).toBe("signed-token");

    await user.click(screen.getByRole("button", { name: "Log out" }));
    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeTruthy();
    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();

    await user.click(screen.getByRole("link", { name: "Open administrator dashboard" }));
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Administrator dashboard" })).toBeNull();
    });
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeTruthy();
  });

  it("restores a saved session from the canonical current-user endpoint", async () => {
    localStorage.setItem("token", "existing-token");
    render(<TestApplication />);

    expect(await screen.findByText("School Administrator")).toBeTruthy();
    expect(authApi.getMe).toHaveBeenCalledOnce();
    expect(localStorage.getItem("user")).toContain(administrator.email);
  });

  it("redesigned login presents branding while preserving form labels and IDs", async () => {
    render(<TestApplication initialPath="/login" />);
    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeTruthy();
    expect(screen.getByText("Examinations & results")).toBeTruthy();
    expect(screen.getByText("Attendance management")).toBeTruthy();
    expect(screen.getByText("School communications")).toBeTruthy();
    expect(document.getElementById("login-email")).toBeTruthy();
    expect(document.getElementById("login-password")).toBeTruthy();
    expect(screen.getByLabelText("Email address")).toBeTruthy();
    expect(screen.getByLabelText("Password")).toBeTruthy();
  });

  it("keeps Zod validation, password visibility and server-error behaviour", async () => {
    const user = userEvent.setup();
    render(<TestApplication initialPath="/login" />);
    await screen.findByRole("heading", { name: "Welcome back" });

    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter a valid email address")).toBeTruthy();
    expect(screen.getByText("Password is required")).toBeTruthy();
    expect(authApi.login).not.toHaveBeenCalled();

    const password = screen.getByLabelText("Password");
    expect(password.getAttribute("type")).toBe("password");
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(password.getAttribute("type")).toBe("text");
    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password.getAttribute("type")).toBe("password");

    authApi.login.mockRejectedValue(new Error("Invalid credentials"));
    await user.type(screen.getByLabelText("Email address"), administrator.email);
    await user.type(password, "WrongPassword1");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("Invalid credentials")).toBeTruthy();
  });

  it("clears an invalid saved session and redirects to login", async () => {
    localStorage.setItem("token", "expired-token");
    authApi.getMe.mockRejectedValue({ status: 401, message: "Token has expired" });
    render(<TestApplication />);

    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeTruthy();
    expect(localStorage.getItem("token")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Administrator dashboard" })).toBeNull();
  });
});
