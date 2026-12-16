import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, GraduationCap, ClipboardCheck, CalendarCheck, Megaphone } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

const capabilities = [
  { icon: ClipboardCheck, label: "Examinations & results" },
  { icon: CalendarCheck, label: "Attendance management" },
  { icon: Megaphone, label: "School communications" },
];

export default function AuthPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema) });

  const onSubmit = async ({ email, password }) => {
    setServerError("");
    try {
      await login(email, password);
      navigate(location.state?.from?.pathname || "/dashboard", { replace: true });
    } catch (error) {
      setServerError(error.message || "Unable to sign in. Please try again.");
    }
  };

  return (
    <main className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      {/* Branding panel — desktop split-screen */}
      <aside className="hidden w-[45%] flex-col justify-between bg-navy-950 p-10 text-slate-200 lg:flex xl:p-14">
        <div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-gold p-2.5 text-navy-950">
              <GraduationCap size={24} aria-hidden="true" />
            </div>
            <div>
              <p className="font-bold text-white">Mukuru Outreach Academy</p>
              <p className="text-sm text-slate-400">Exam Management System</p>
            </div>
          </div>

          <h2 className="mt-16 text-3xl font-bold leading-tight text-white xl:text-4xl">
            School examinations,<br />managed in one place.
          </h2>
          <div className="mt-5 h-1 w-14 rounded-full bg-gold" aria-hidden="true" />
          <p className="mt-5 max-w-md text-sm leading-relaxed text-slate-400">
            Sign in with your school account to access examinations, results,
            attendance and communications.
          </p>

          <ul className="mt-10 space-y-4">
            {capabilities.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-3 text-sm font-medium text-slate-200">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-800 text-teal-300">
                  <Icon size={17} aria-hidden="true" />
                </span>
                {label}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-slate-500">Mukuru Outreach Academy</p>
      </aside>

      {/* Mobile branding header */}
      <div className="flex items-center gap-3 bg-navy-950 px-5 py-4 lg:hidden">
        <div className="rounded-lg bg-gold p-2 text-navy-950">
          <GraduationCap size={20} aria-hidden="true" />
        </div>
        <div>
          <p className="text-sm font-bold text-white">Mukuru Outreach Academy</p>
          <p className="text-xs text-slate-400">Exam Management System</p>
        </div>
      </div>

      {/* Authentication panel */}
      <div className="flex flex-1 items-center justify-center p-4 sm:p-8" data-testid="login-panel">
        <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
          <h1 className="text-2xl font-bold text-navy-950">Welcome back</h1>
          <p className="mb-6 mt-1 text-sm text-slate-600">Sign in with your school account.</p>

          {serverError && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{serverError}</p>}

          <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
            <div>
              <label htmlFor="login-email" className="mb-1 block text-sm font-medium text-slate-800">Email address</label>
              <input id="login-email" type="email" autoComplete="username" className="input-field" {...register("email")} />
              {errors.email && <p role="alert" className="mt-1 text-sm text-red-700">{errors.email.message}</p>}
            </div>
            <div>
              <label htmlFor="login-password" className="mb-1 block text-sm font-medium text-slate-800">Password</label>
              <div className="relative">
                <input id="login-password" type={showPassword ? "text" : "password"} autoComplete="current-password" className="input-field pr-11" {...register("password")} />
                <button type="button" className="absolute inset-y-0 right-0 flex min-w-9 items-center justify-center px-3 text-slate-600 hover:text-navy-900" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {errors.password && <p role="alert" className="mt-1 text-sm text-red-700">{errors.password.message}</p>}
            </div>
            <button type="submit" disabled={isSubmitting} className="btn-primary w-full py-2.5" aria-busy={isSubmitting || undefined}>
              {isSubmitting ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="mt-5 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-600">
            First administrator? Ask the local system operator to bootstrap the initial school administrator before signing in. Account registration is restricted to administrators and is not public.
          </p>
        </section>
      </div>
    </main>
  );
}
