import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { ApiKeyModal } from './ApiKeyModal';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../ui/Modal', () => ({ Modal: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
const key = `cl_live_${'a'.repeat(32)}`;
function openModal() {
  render(<ApiKeyModal isOpen onClose={() => {}} apiKey={key} application={{ id: 'demo', name: 'Demo', environment: 'testing', description: '', owner: 'owner', apiKeyPrefix: 'cl_live_aaaa', isActive: true, lastUsedAt: null }} />);
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  window.getSelection()?.removeAllRanges();
});
describe('API key copy', () => {
  it('copies the exact key when clipboard access succeeds', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    openModal();
    fireEvent.click(screen.getByRole('button', { name: 'Copy Key' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(writeText).toHaveBeenCalledWith(key);
  });
  it('selects the exact key when clipboard access is unavailable', async () => {
    vi.stubGlobal('navigator', {});
    openModal();
    fireEvent.click(screen.getByRole('button', { name: 'Copy Key' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(window.getSelection()?.toString()).toBe(key);
    expect(toast.success).not.toHaveBeenCalled();
  });
  it('selects the complete snippet when clipboard access is denied', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) } });
    openModal();
    fireEvent.click(screen.getByRole('button', { name: 'Copy cURL' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(window.getSelection()?.toString()).toBe(document.querySelector('pre')?.textContent);
    expect(toast.success).not.toHaveBeenCalled();
  });
});
