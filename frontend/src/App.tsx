import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Layers } from 'lucide-react';
import { AdminRoute } from './components/auth/AdminRoute';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { EmptyState } from './components/ui/EmptyState';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RegisterPage } from './pages/RegisterPage';

interface ModulePlaceholderProps {
  title: string;
  phase: string;
  description: string;
}

const ModulePlaceholder: React.FC<ModulePlaceholderProps> = ({
  title,
  phase,
  description,
}) => {
  const navigate = useNavigate();

  return (
    <div className="p-4 lg:p-8">
      <div className="mb-6 flex items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {title}
        </h1>
        <span className="rounded-md border border-blue-500/20 bg-blue-500/10 px-2.5 py-0.5 font-mono text-xs text-blue-600 dark:text-blue-400">
          {phase}
        </span>
      </div>

      <EmptyState
        title={`${title} Workspace Ready`}
        description={description}
        icon={<Layers className="h-6 w-6 text-blue-500" />}
        action={{
          label: 'Return to Dashboard',
          onClick: () => navigate('/dashboard'),
        }}
      />
    </div>
  );
};

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              <Route element={<ProtectedRoute />}>
                <Route element={<DashboardLayout />}>
                  <Route path="/" element={<Navigate to="/dashboard" replace />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route
                    path="/logs"
                    element={
                      <ModulePlaceholder
                        title="Log Explorer"
                        phase="Upcoming Module"
                        description="Advanced full-text search, time-range filtering, live log tailing, and structured metadata export will be activated here."
                      />
                    }
                  />
                  <Route
                    path="/applications"
                    element={
                      <ModulePlaceholder
                        title="Applications & Services"
                        phase="Upcoming Module"
                        description="Service health overview, throughput telemetry, and error budget tracking across microservices."
                      />
                    }
                  />
                  <Route
                    path="/alerts"
                    element={
                      <ModulePlaceholder
                        title="Alert Rules & Incidents"
                        phase="Upcoming Module"
                        description="Configure threshold and pattern-based alert rules, review triggered incidents, and manage acknowledgments."
                      />
                    }
                  />
                  <Route
                    path="/reports"
                    element={
                      <ModulePlaceholder
                        title="Analytics & Reports"
                        phase="Upcoming Module"
                        description="Generate scheduled observability reports, incident summaries, and compliance exports."
                      />
                    }
                  />
                  <Route
                    path="/profile"
                    element={
                      <ModulePlaceholder
                        title="Profile & Security"
                        phase="Upcoming Module"
                        description="Manage your profile display name, rotate account credentials, and inspect session permissions."
                      />
                    }
                  />

                  <Route element={<AdminRoute />}>
                    <Route
                      path="/admin"
                      element={
                        <ModulePlaceholder
                          title="Admin Console"
                          phase="Upcoming Module"
                          description="Manage workspace users, assign RBAC roles, and configure log retention and ingestion keys."
                        />
                      }
                    />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
