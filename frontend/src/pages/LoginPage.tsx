import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiClient, ApiClientError } from '../api/client';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { AuthResponse } from '../types/auth';

interface FieldErrors {
  email?: string;
  password?: string;
}

export const LoginPage: React.FC = () => {
  const { isAuthenticated, isLoading, loginSession } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ||
    '/dashboard';

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleQuickDemoFill = () => {
    setEmail('admin@centrallog.local');
    setPassword('password123');
    setError(null);
    setFieldErrors({});
  };

  const validateForm = (): boolean => {
    const nextErrors: FieldErrors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = 'Please enter a valid work email address.';
    }

    if (password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.';
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!validateForm()) {
      return;
    }

    setLoading(true);

    try {
      const data = await apiClient.post<AuthResponse>(
        '/auth/login',
        { email: email.trim(), password },
        { skipAuth: true }
      );

      loginSession(data.token, data.user);
      toast.success(`Welcome back, ${data.user.name}.`);
      navigate(fromPath, { replace: true });
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        if (err.errors && err.errors.length > 0) {
          const mapped: FieldErrors = {};
          for (const item of err.errors) {
            if (item.field === 'email' || item.field === 'password') {
              mapped[item.field] = item.message;
            }
          }
          setFieldErrors(mapped);
        }
        setError(err.message);
        toast.error(err.message, { title: 'Sign in failed' });
      } else if (err instanceof Error) {
        setError(err.message);
        toast.error(err.message);
      } else {
        const fallback = 'Unable to connect to the backend service.';
        setError(fallback);
        toast.error(fallback);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 p-4 transition-colors duration-200 dark:bg-[#090d16]">
      <div className="absolute top-6 right-6 z-20">
        <ThemeToggle />
      </div>

      <div className="pointer-events-none absolute top-1/4 left-1/2 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-500/10 blur-[120px] dark:bg-blue-600/15" />
      <div className="pointer-events-none absolute right-1/4 bottom-1/4 h-[400px] w-[400px] rounded-full bg-indigo-500/10 blur-[100px] dark:bg-violet-600/15" />

      <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/50 backdrop-blur-xl transition-colors duration-200 dark:border-slate-800 dark:bg-[#111726]/80 dark:shadow-2xl dark:shadow-black/80">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 h-14 w-14 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-violet-600 p-0.5 shadow-xl shadow-blue-500/30">
            <div className="flex h-full w-full items-center justify-center rounded-[14px] bg-slate-950 dark:bg-[#090d16]">
              <Activity className="h-7 w-7 text-blue-400" />
            </div>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            CentralLog Hub
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Enterprise DevOps Monitoring &amp; Observability
          </p>
        </div>

        <div className="mb-6">
          <button
            type="button"
            onClick={handleQuickDemoFill}
            className="group flex w-full items-center justify-center space-x-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-blue-700 shadow-sm transition-all hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-600/20 dark:text-blue-300 dark:hover:bg-blue-600/30"
          >
            <Sparkles className="h-4 w-4 text-blue-600 transition-transform group-hover:scale-110 dark:text-blue-400" />
            <span>Quick Demo Fill (Admin)</span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start space-x-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500 dark:text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
            >
              Work Email
            </label>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 dark:text-slate-500">
                <Mail className="h-4 w-4" />
              </div>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }
                }}
                placeholder="admin@centrallog.local"
                aria-invalid={Boolean(fieldErrors.email)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pr-4 pl-10 font-mono text-sm text-slate-900 placeholder-slate-400 outline-none transition-all focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700/80 dark:bg-[#090d16] dark:text-slate-100 dark:placeholder-slate-600"
              />
            </div>
            {fieldErrors.email && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300"
            >
              Password
            </label>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 dark:text-slate-500">
                <Lock className="h-4 w-4" />
              </div>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
                placeholder="••••••••••••"
                aria-invalid={Boolean(fieldErrors.password)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pr-4 pl-10 font-mono text-sm text-slate-900 placeholder-slate-400 outline-none transition-all focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700/80 dark:bg-[#090d16] dark:text-slate-100 dark:placeholder-slate-600"
              />
            </div>
            {fieldErrors.password && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center space-x-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition-all hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <>
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <span>Sign In to Telemetry Hub</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-600 dark:text-slate-400">
          Need an observability account?{' '}
          <Link
            to="/register"
            className="font-semibold text-blue-600 transition hover:text-blue-500 dark:text-blue-400 dark:hover:text-blue-300"
          >
            Create Viewer Account
          </Link>
        </p>

        <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-5 font-mono text-xs text-slate-500 dark:border-slate-800/80">
          <div className="flex items-center space-x-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-500" />
            <span>256-bit TLS Encrypted</span>
          </div>
          <span>MongoDB Integrated</span>
        </div>
      </div>
    </div>
  );
};
