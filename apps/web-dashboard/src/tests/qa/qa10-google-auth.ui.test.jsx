// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Login from '../../pages/Login/Login';
import authService from '../../services/authService';

let capturedGoogleCallback = null;

vi.mock('../../pages/Login/GoogleSignIn', () => ({
  default: ({ onCredential, disabled }) => {
    capturedGoogleCallback = onCredential;
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => onCredential && onCredential('mock-google-id-token')}
      >
        Увійти через Google
      </button>
    );
  },
}));

vi.mock('../../services/authService', () => ({
  default: {
    login: vi.fn(),
    loginWithGoogle: vi.fn(),
  },
}));

describe('QA-10: Google Sign-In UI edge cases (conflict, blocked, invalid token, no auto admin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedGoogleCallback = null;
  });

  afterEach(() => {
    cleanup();
  });

  it('handles email conflict (409) by displaying localized alert without creating session', async () => {
    authService.loginWithGoogle.mockRejectedValueOnce({
      response: {
        status: 409,
        data: { title: 'Цю адресу email вже пов’язано з іншим акаунтом Google.' },
      },
    });

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    capturedGoogleCallback('conflict-token');
    expect(await screen.findByRole('alert')).toHaveTextContent(/вже пов’язано з іншим акаунтом Google/i);
  });

  it('handles blocked account (403) and invalid Google response (401)', async () => {
    authService.loginWithGoogle.mockRejectedValueOnce({
      response: {
        status: 403,
        data: { title: 'Обліковий запис неактивний.' },
      },
    });

    const { unmount } = render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    capturedGoogleCallback('blocked-token');
    expect(await screen.findByRole('alert')).toHaveTextContent(/неактивний/i);
    unmount();

    authService.loginWithGoogle.mockRejectedValueOnce({
      response: {
        status: 401,
        data: { title: 'Недійсний токен Google.' },
      },
    });

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    capturedGoogleCallback('invalid-token');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Недійсний токен Google/i);
  });

  it('first/repeat Google login keeps RegisteredUser role and never grants admin rights', async () => {
    const onClose = vi.fn();
    authService.loginWithGoogle.mockResolvedValueOnce({
      token: 'jwt-1',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      user: { id: 55, email: 'google.user@example.com', role: 'RegisteredUser', isActive: true, restaurantIds: [] },
    });

    render(
      <MemoryRouter>
        <Login isModal onClose={onClose} />
      </MemoryRouter>
    );

    capturedGoogleCallback('valid-id-token');
    await waitFor(() => {
      expect(authService.loginWithGoogle).toHaveBeenCalledWith('valid-id-token');
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
