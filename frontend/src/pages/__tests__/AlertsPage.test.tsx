import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { alertsApi } from '../../api/alerts';
import { applicationsApi } from '../../api/applications';
import { useAuth } from '../../context/AuthContext';
import { ThemeProvider } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { AlertsPage } from '../AlertsPage';

vi.mock('../../api/alerts', () => ({
  alertsApi: {
    listRules: vi.fn(),
    listEvents: vi.fn(),
    createRule: vi.fn(),
    updateRule: vi.fn(),
    deleteRule: vi.fn(),
    acknowledgeEvent: vi.fn(),
    resolveEvent: vi.fn(),
  },
}));

vi.mock('../../api/applications', () => ({
  applicationsApi: {
    list: vi.fn(),
  },
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../../context/ToastContext', () => ({
  useToast: vi.fn(),
}));

function renderAlertsPage() {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <AlertsPage />
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe('AlertsPage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(applicationsApi.list).mockResolvedValue({
      success: true,
      applications: [],
    });
    vi.mocked(useToast).mockReturnValue({
      showToast: vi.fn(),
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      warning: vi.fn(),
      dismissToast: vi.fn(),
    });
    vi.mocked(alertsApi.listRules).mockResolvedValue({
      success: true,
      rules: [
        {
          _id: 'rule-1',
          name: 'Auth 5xx Spike',
          description: 'Detects elevated error bursts in auth-service',
          applicationId: null,
          severity: 'ERROR',
          keyword: '',
          thresholdCount: 5,
          windowMinutes: 10,
          cooldownMinutes: 30,
          notifyEmail: false,
          notificationEmail: '',
          isEnabled: true,
          lastTriggeredAt: null,
          createdAt: '2026-12-06T08:00:00.000Z',
        },
      ],
    });
    vi.mocked(alertsApi.listEvents).mockResolvedValue({
      success: true,
      openCount: 1,
      events: [
        {
          _id: 'evt-1',
          ruleId: 'rule-1',
          ruleName: 'Auth 5xx Spike',
          applicationId: null,
          applicationName: 'auth-service',
          severity: 'ERROR',
          matchedCount: 6,
          thresholdCount: 5,
          windowMinutes: 10,
          message: '6 ERROR events matched within 10m window',
          status: 'open',
          triggeredAt: '2026-12-06T10:15:00.000Z',
          emailDispatched: false,
        },
      ],
      pagination: {
        page: 1,
        limit: 15,
        total: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      },
    });
  });

  it('renders open incident count and switches to alert rules tab for admin', async () => {
    const user = userEvent.setup();
    vi.mocked(useAuth).mockReturnValue({
      user: {
        id: 'u-admin',
        name: 'Admin User',
        email: 'admin@centrallog.dev',
        role: 'admin',
      },
      token: 'jwt-1',
      isAuthenticated: true,
      isAdmin: true,
      isLoading: false,
      loginSession: vi.fn(),
      updateUser: vi.fn(),
      refreshUser: vi.fn(),
      logout: vi.fn(),
    });

    renderAlertsPage();

    await waitFor(() => {
      expect(screen.getByText('1 Open')).toBeInTheDocument();
    });

    expect(
      screen.getByText('6 ERROR events matched within 10m window')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Create Rule/i })
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Alert Rules \(1\)/i }));

    expect(
      screen.getByText('Detects elevated error bursts in auth-service')
    ).toBeInTheDocument();
  });

  it('hides admin rule creation controls for viewer accounts', async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: {
        id: 'u-viewer',
        name: 'Viewer User',
        email: 'viewer@centrallog.dev',
        role: 'viewer',
      },
      token: 'jwt-2',
      isAuthenticated: true,
      isAdmin: false,
      isLoading: false,
      loginSession: vi.fn(),
      updateUser: vi.fn(),
      refreshUser: vi.fn(),
      logout: vi.fn(),
    });

    renderAlertsPage();

    await waitFor(() => {
      expect(screen.getByText('1 Open')).toBeInTheDocument();
    });

    expect(
      screen.queryByRole('button', { name: /Create Rule/i })
    ).not.toBeInTheDocument();
  });
});
