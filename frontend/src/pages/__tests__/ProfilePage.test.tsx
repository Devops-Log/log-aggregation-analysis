import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ProfilePage } from '../ProfilePage';

vi.mock('../../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/client')>();
  return {
    ...actual,
    apiClient: {
      ...actual.apiClient,
      patch: vi.fn(),
    },
  };
});

vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../../context/ToastContext', () => ({
  useToast: vi.fn(),
}));

const mockUpdateUser = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();

describe('ProfilePage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({
      showToast: vi.fn(),
      success: mockToastSuccess,
      error: mockToastError,
      info: vi.fn(),
      warning: vi.fn(),
      dismissToast: vi.fn(),
    });
  });

  it('uploads a valid PNG image and updates the user avatar', async () => {
    const user = userEvent.setup();
    vi.mocked(useAuth).mockReturnValue({
      user: {
        id: 'u-1',
        name: 'DevOps Lead',
        email: 'admin@centrallog.local',
        role: 'admin',
        avatarUrl: null,
      },
      token: 'jwt-1',
      isAuthenticated: true,
      isAdmin: true,
      isLoading: false,
      loginSession: vi.fn(),
      updateUser: mockUpdateUser,
      refreshUser: vi.fn(),
      logout: vi.fn(),
    });

    const samplePng = 'data:image/png;base64,AAAA';
    vi.mocked(apiClient.patch).mockResolvedValue({
      success: true,
      user: {
        id: 'u-1',
        name: 'DevOps Lead',
        email: 'admin@centrallog.local',
        role: 'admin',
        avatarUrl: samplePng,
      },
    });

    render(<ProfilePage />);

    const fileInput = screen.getByLabelText('Upload profile picture');
    const pngFile = new File(['png-bytes'], 'avatar.png', { type: 'image/png' });
    await user.upload(fileInput, pngFile);

    await waitFor(() => {
      expect(apiClient.patch).toHaveBeenCalledWith(
        '/auth/profile',
        expect.objectContaining({
          avatarUrl: expect.stringMatching(/^data:image\/png;base64,/),
        })
      );
    });

    expect(mockUpdateUser).toHaveBeenCalledWith(
      expect.objectContaining({ avatarUrl: samplePng })
    );
    expect(mockToastSuccess).toHaveBeenCalledWith('Profile picture updated.');
  });

  it('rejects unsupported file types before calling the API', async () => {
    const user = userEvent.setup({ applyAccept: false });
    vi.mocked(useAuth).mockReturnValue({
      user: {
        id: 'u-1',
        name: 'DevOps Lead',
        email: 'admin@centrallog.local',
        role: 'admin',
        avatarUrl: null,
      },
      token: 'jwt-1',
      isAuthenticated: true,
      isAdmin: true,
      isLoading: false,
      loginSession: vi.fn(),
      updateUser: mockUpdateUser,
      refreshUser: vi.fn(),
      logout: vi.fn(),
    });

    render(<ProfilePage />);

    const fileInput = screen.getByLabelText('Upload profile picture');
    const svgFile = new File(['<svg></svg>'], 'avatar.svg', {
      type: 'image/svg+xml',
    });
    await user.upload(fileInput, svgFile);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Please choose a PNG, JPEG, WebP, or GIF image.'
      );
    });
    expect(apiClient.patch).not.toHaveBeenCalled();
  });

  it('removes an existing profile picture when Remove is clicked', async () => {
    const user = userEvent.setup();
    vi.mocked(useAuth).mockReturnValue({
      user: {
        id: 'u-1',
        name: 'DevOps Lead',
        email: 'admin@centrallog.local',
        role: 'admin',
        avatarUrl: 'data:image/png;base64,AAAA',
      },
      token: 'jwt-1',
      isAuthenticated: true,
      isAdmin: true,
      isLoading: false,
      loginSession: vi.fn(),
      updateUser: mockUpdateUser,
      refreshUser: vi.fn(),
      logout: vi.fn(),
    });

    vi.mocked(apiClient.patch).mockResolvedValue({
      success: true,
      user: {
        id: 'u-1',
        name: 'DevOps Lead',
        email: 'admin@centrallog.local',
        role: 'admin',
        avatarUrl: null,
      },
    });

    render(<ProfilePage />);

    expect(screen.getByAltText('DevOps Lead profile')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Remove/i }));

    await waitFor(() => {
      expect(apiClient.patch).toHaveBeenCalledWith('/auth/profile', {
        avatarUrl: null,
      });
    });

    expect(mockUpdateUser).toHaveBeenCalledWith(
      expect.objectContaining({ avatarUrl: null })
    );
    expect(mockToastSuccess).toHaveBeenCalledWith('Profile picture removed.');
  });
});
