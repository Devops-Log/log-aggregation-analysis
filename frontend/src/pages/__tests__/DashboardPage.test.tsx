import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyticsApi } from '../../api/analytics';
import { applicationsApi } from '../../api/applications';
import { ThemeProvider } from '../../context/ThemeContext';
import { useLogStream } from '../../hooks/useLogStream';
import type {
  AnalyticsApplicationsResponse,
  AnalyticsSummaryResponse,
  AnalyticsTimeseriesResponse,
  RecentActivityResponse,
} from '../../types/analytics';
import { DashboardPage } from '../DashboardPage';

vi.mock('../../api/analytics', () => ({
  analyticsApi: {
    getSummary: vi.fn(),
    getTimeseries: vi.fn(),
    getApplications: vi.fn(),
    getRecentActivity: vi.fn(),
  },
}));

vi.mock('../../api/applications', () => ({
  applicationsApi: {
    list: vi.fn(),
  },
}));

vi.mock('../../hooks/useLogStream', () => ({
  useLogStream: vi.fn(),
}));

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
  }
});

function renderDashboard() {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <DashboardPage />
      </ThemeProvider>
    </MemoryRouter>
  );
}

const mockTogglePause = vi.fn();
const mockClearLiveLogs = vi.fn();

describe('DashboardPage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(applicationsApi.list).mockResolvedValue({
      success: true,
      applications: [],
    });
    vi.mocked(useLogStream).mockReturnValue({
      status: 'connected',
      liveLogs: [],
      lastEventAt: null,
      isPaused: false,
      pause: vi.fn(),
      resume: vi.fn(),
      togglePause: mockTogglePause,
      clearLiveLogs: mockClearLiveLogs,
    });
  });

  it('renders loading skeletons while analytics requests are in flight', () => {
    vi.mocked(analyticsApi.getSummary).mockReturnValue(new Promise(() => {}));
    vi.mocked(analyticsApi.getTimeseries).mockReturnValue(new Promise(() => {}));
    vi.mocked(analyticsApi.getApplications).mockReturnValue(new Promise(() => {}));
    vi.mocked(analyticsApi.getRecentActivity).mockReturnValue(new Promise(() => {}));

    renderDashboard();

    expect(
      screen.getByLabelText('Loading overview metrics')
    ).toBeInTheDocument();
  });

  it('renders KPI cards, spike alert, health matrix, recent activity, and live badge', async () => {
    const summaryData: AnalyticsSummaryResponse = {
      range: '24h',
      windowStart: '2026-12-04T12:00:00.000Z',
      windowEnd: '2026-12-05T12:00:00.000Z',
      totalLogs: 1250,
      debugCount: 150,
      infoCount: 895,
      warnCount: 100,
      errorCount: 102,
      criticalCount: 3,
      sampleLogsCount: 10,
      errorRate: 8.4,
      activeApplications: 4,
      totalApplications: 5,
      activeServicesCount: 4,
      severityBreakdown: [
        { level: 'DEBUG', count: 150 },
        { level: 'INFO', count: 895 },
        { level: 'WARN', count: 100 },
        { level: 'ERROR', count: 102 },
        { level: 'CRITICAL', count: 3 },
      ],
      spikeSummary: {
        isSpike: true,
        recentErrors: 80,
        previousErrors: 25,
        recentErrorRate: 12.5,
        previousErrorRate: 4.1,
        deltaPercent: 8.4,
        summary: 'Error spike detected: 80 errors in recent half vs 25 earlier (+8.4%).',
      },
    };

    const tsData: AnalyticsTimeseriesResponse = {
      range: '24h',
      granularity: 'hour',
      series: [
        {
          bucket: '11:00',
          timestamp: '2026-12-05T11:00:00.000Z',
          total: 600,
          errors: 40,
          warnings: 50,
          info: 510,
        },
        {
          bucket: '12:00',
          timestamp: '2026-12-05T12:00:00.000Z',
          total: 650,
          errors: 65,
          warnings: 50,
          info: 535,
        },
      ],
    };

    const appsData: AnalyticsApplicationsResponse = {
      range: '24h',
      applications: [
        {
          id: 'app-1',
          name: 'payments-api',
          environment: 'production',
          isActive: true,
          isRegistered: true,
          apiKeyPrefix: 'cl_live_abcd',
          totalLogs: 500,
          errorCount: 42,
          warnCount: 20,
          criticalCount: 0,
          sampleLogsCount: 0,
          errorRate: 8.4,
          healthStatus: 'degraded',
          healthScore: 79,
          healthReason: 'Elevated error rate (8.4%)',
          lastLogAt: '2026-12-05T12:00:00.000Z',
        },
      ],
    };

    const recentData: RecentActivityResponse = {
      range: '24h',
      logs: [
        {
          _id: 'log-1',
          service: 'payments-api',
          environment: 'production',
          level: 'ERROR',
          message: 'Stripe gateway timeout after 5000ms',
          timestamp: '2026-12-05T12:00:00.000Z',
        },
      ],
    };

    vi.mocked(analyticsApi.getSummary).mockResolvedValue(summaryData);
    vi.mocked(analyticsApi.getTimeseries).mockResolvedValue(tsData);
    vi.mocked(analyticsApi.getApplications).mockResolvedValue(appsData);
    vi.mocked(analyticsApi.getRecentActivity).mockResolvedValue(recentData);

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('1,250')).toBeInTheDocument();
    });

    const kpiSection = screen.getByLabelText('Overview KPIs');
    expect(within(kpiSection).getByText('8.4%')).toBeInTheDocument();
    expect(within(kpiSection).getByText('3')).toBeInTheDocument();
    expect(within(kpiSection).getByText('4')).toBeInTheDocument();
    expect(screen.getByTestId('live-stream-badge')).toHaveTextContent(
      'Live Connected'
    );
    expect(
      screen.getByText('Error Frequency Spike Detected')
    ).toBeInTheDocument();
    expect(screen.getByText('Degraded')).toBeInTheDocument();
    expect(
      screen.getByText('Stripe gateway timeout after 5000ms')
    ).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '7d' }));
    await waitFor(() => {
      expect(analyticsApi.getSummary).toHaveBeenCalledWith({
        range: '7d',
        applicationId: undefined,
      });
    });

    await user.click(
      screen.getByRole('button', { name: 'Pause live stream' })
    );
    expect(mockTogglePause).toHaveBeenCalledTimes(1);
  });

  it('renders empty states when no logs or applications exist', async () => {
    vi.mocked(analyticsApi.getSummary).mockResolvedValue({
      range: '24h',
      windowStart: '2026-12-04T12:00:00.000Z',
      windowEnd: '2026-12-05T12:00:00.000Z',
      totalLogs: 0,
      debugCount: 0,
      infoCount: 0,
      warnCount: 0,
      errorCount: 0,
      criticalCount: 0,
      sampleLogsCount: 0,
      errorRate: 0,
      activeApplications: 0,
      totalApplications: 0,
      activeServicesCount: 0,
      severityBreakdown: [
        { level: 'DEBUG', count: 0 },
        { level: 'INFO', count: 0 },
        { level: 'WARN', count: 0 },
        { level: 'ERROR', count: 0 },
        { level: 'CRITICAL', count: 0 },
      ],
      spikeSummary: {
        isSpike: false,
        recentErrors: 0,
        previousErrors: 0,
        recentErrorRate: 0,
        previousErrorRate: 0,
        deltaPercent: 0,
        summary: 'No logs recorded in selected window.',
      },
    });
    vi.mocked(analyticsApi.getTimeseries).mockResolvedValue({
      range: '24h',
      granularity: 'hour',
      series: [],
    });
    vi.mocked(analyticsApi.getApplications).mockResolvedValue({
      range: '24h',
      applications: [],
    });
    vi.mocked(analyticsApi.getRecentActivity).mockResolvedValue({
      range: '24h',
      logs: [],
    });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('No time-series events yet')).toBeInTheDocument();
    });
    expect(screen.getByText('No severity data')).toBeInTheDocument();
    expect(
      screen.getByText('No applications reporting yet')
    ).toBeInTheDocument();
    expect(screen.getByText('No recent activity')).toBeInTheDocument();
  });

  it('renders error state and retries when analytics API fails', async () => {
    vi.mocked(analyticsApi.getSummary).mockRejectedValue(
      new Error('MongoDB aggregation timeout')
    );
    vi.mocked(analyticsApi.getTimeseries).mockRejectedValue(
      new Error('MongoDB aggregation timeout')
    );
    vi.mocked(analyticsApi.getApplications).mockRejectedValue(
      new Error('MongoDB aggregation timeout')
    );
    vi.mocked(analyticsApi.getRecentActivity).mockRejectedValue(
      new Error('MongoDB aggregation timeout')
    );

    renderDashboard();

    await waitFor(() => {
      expect(
        screen.getByText('Unable to load dashboard analytics')
      ).toBeInTheDocument();
    });
    expect(
      screen.getByText('MongoDB aggregation timeout')
    ).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(analyticsApi.getSummary).toHaveBeenCalledTimes(2);
  });
});
