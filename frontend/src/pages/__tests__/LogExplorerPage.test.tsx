import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applicationsApi } from '../../api/applications';
import { logsApi } from '../../api/logs';
import { useAuth } from '../../context/AuthContext';
import { ThemeProvider } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { LogExplorerPage } from '../LogExplorerPage';

vi.mock('../../api/applications', () => ({
  applicationsApi: {
    list: vi.fn(),
  },
}));

vi.mock('../../api/logs', () => ({
  logsApi: {
    list: vi.fn(),
    seedSamples: vi.fn(),
  },
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../../context/ToastContext', () => ({
  useToast: vi.fn(),
}));

function renderExplorer() {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <LogExplorerPage />
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe('LogExplorerPage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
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
    vi.mocked(useToast).mockReturnValue({
      showToast: vi.fn(),
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      warning: vi.fn(),
      dismissToast: vi.fn(),
    });
    vi.mocked(applicationsApi.list).mockResolvedValue({
      success: true,
      applications: [
        {
          id: 'app-1',
          name: 'checkout-api',
          environment: 'production',
          description: 'Checkout telemetry',
          owner: 'u-admin',
          apiKeyPrefix: 'cl_live_1111',
          isActive: true,
          lastUsedAt: null,
          createdAt: '2026-12-06T09:00:00.000Z',
          updatedAt: '2026-12-06T09:00:00.000Z',
        },
      ],
    });
  });

  it('renders fetched logs and opens the detail drawer on row click', async () => {
    const user = userEvent.setup();
    vi.mocked(logsApi.list).mockResolvedValue({
      success: true,
      logs: [
        {
          _id: 'log-1',
          applicationId: {
            _id: 'app-1',
            name: 'checkout-api',
            environment: 'production',
            apiKeyPrefix: 'cl_live_1111',
          },
          service: 'checkout-api',
          environment: 'production',
          level: 'ERROR',
          message: 'Payment gateway timeout during capture',
          traceId: 'trace-9001',
          metadata: { orderId: 'ord-42', latencyMs: 5004 },
          timestamp: '2026-12-06T10:00:00.000Z',
        },
      ],
      pagination: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      },
    });

    renderExplorer();

    await waitFor(() => {
      expect(
        screen.getByText('Payment gateway timeout during capture')
      ).toBeInTheDocument();
    });

    expect(screen.getByText('1 events')).toBeInTheDocument();

    const row = screen.getByLabelText('Inspect ERROR log from checkout-api');
    await user.click(row);

    const dialog = screen.getByRole('dialog', { name: 'Log entry details' });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText(/Telemetry Context/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/ord-42/)).toBeInTheDocument();
  });

  it('filters logs by severity when a severity pill is clicked', async () => {
    const user = userEvent.setup();
    vi.mocked(logsApi.list).mockResolvedValue({
      success: true,
      logs: [],
      pagination: {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      },
    });

    renderExplorer();

    await waitFor(() => {
      expect(logsApi.list).toHaveBeenCalledTimes(1);
    });

    const criticalBtn = screen.getByRole('button', { name: 'CRITICAL' });
    await user.click(criticalBtn);

    await waitFor(() => {
      expect(logsApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({
          level: 'CRITICAL',
          page: 1,
        })
      );
    });
  });
});
