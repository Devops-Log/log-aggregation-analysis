import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, ApiClientError } from '../../api/client';
import { ThemeProvider } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { LoginPage } from '../LoginPage';

vi.mock('../../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/client')>();
  return {
    ...actual,
    apiClient: {
      ...actual.apiClient,
      post: vi.fn(),
    },
  };
});

vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../../context/ToastContext', () => ({
  useToast: vi.fn(),
}));

const mockLoginSession = vi.fn();
const mockToastSuccess = vi.fn();

function renderLogin() {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <LoginPage />
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe('LoginPage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      token: null,
      isAuthenticated: false,
      isAdmin: false,
      isLoading: false,
      loginSession: mockLoginSession,
      updateUser: vi.fn(),
      refreshUser: vi.fn(),
      logout: vi.fn(),
    });
    vi.mocked(useToast).mockReturnValue({
      showToast: vi.fn(),
      success: mockToastSuccess,
      error: vi.fn(),
      info: vi.fn(),
      warning: vi.fn(),
      dismissToast: vi.fn(),
    });
  });

  it('validates email format and minimum password length before calling API', async () => {
    const user = userEvent.setup();
    renderLogin();

    const submitButton = screen.getByRole('button', { name: /sign in/i });
    await user.click(submitButton);

    expect(
      screen.getByText('Please enter a valid work email address.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Password must be at least 8 characters.')
    ).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it('populates credentials via Quick Demo Fill and submits login successfully', async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.post).mockResolvedValue({
      success: true,
      token: 'jwt-token-123',
      user: {
        id: 'u-1',
        name: 'System Admin',
        email: 'admin@centrallog.local',
        role: 'admin',
      },
    });

    renderLogin();

    await user.click(
      screen.getByRole('button', { name: /Quick Demo Fill \(Admin\)/i })
    );

    expect(screen.getByLabelText(/Work Email/i)).toHaveValue(
      'admin@centrallog.local'
    );
    expect(screen.getByLabelText(/Password/i)).toHaveValue('password123');

    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        '/auth/login',
        { email: 'admin@centrallog.local', password: 'password123' },
        { skipAuth: true }
      );
    });

    expect(mockLoginSession).toHaveBeenCalledWith(
      'jwt-token-123',
      expect.objectContaining({ email: 'admin@centrallog.local', role: 'admin' })
    );
    expect(mockToastSuccess).toHaveBeenCalledWith('Welcome back, System Admin.');
  });

  it('shows server error banner when credentials are rejected', async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.post).mockRejectedValue(
      new ApiClientError('Invalid email or password', 401)
    );

    renderLogin();

    await user.type(screen.getByLabelText(/Work Email/i), 'ops@centrallog.dev');
    await user.type(screen.getByLabelText(/Password/i), 'wrongpassword');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Invalid email or password'
      );
    });
  });
});
