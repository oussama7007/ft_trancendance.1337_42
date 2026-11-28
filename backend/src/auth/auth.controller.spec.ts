import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { Response } from 'express';

import { AuthController } from './auth.controller.js';
import type { AuthService } from './auth.service.js';

describe('AuthController - login answers', () => {
  const authService = {
    validateCredentials: vi.fn(),
    loginWithGoogle: vi.fn(),
    verifyTotpLogin: vi.fn(),
  };
  const cookie = vi.fn();
  const response = { cookie } as unknown as Response;
  const controller = new AuthController(authService as unknown as AuthService);

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('sets the session cookie when the password is right', async () => {
    authService.validateCredentials.mockResolvedValue({
      requiresTwoFactor: false,
      accessToken: 'token',
      user: { id: 1 },
    });

    const result = await controller.login({ email: 'user@example.com', password: 'x' }, response);

    expect(cookie).toHaveBeenCalledWith('access_token', 'token', expect.objectContaining({ httpOnly: true }));
    expect(result).toEqual({ requiresTwoFactor: false, user: { id: 1 } });
  });

  it('answers with a code instead of a 401 when the password is wrong', async () => {
    authService.validateCredentials.mockRejectedValue(
      new UnauthorizedException('Invalid contact or password'),
    );

    const result = await controller.login({ email: 'user@example.com', password: 'x' }, response);

    expect(result).toEqual({
      ok: false,
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid contact or password',
    });
    expect(cookie).not.toHaveBeenCalled();
  });

  it('keeps the Google error code sent by the service', async () => {
    authService.loginWithGoogle.mockRejectedValue(
      new UnauthorizedException({
        code: 'GOOGLE_ACCOUNT_NOT_LINKED',
        message: 'This Google account is not linked to your iRent account',
      }),
    );

    const result = await controller.googleLogin({ credential: 'id-token' }, response);

    expect(result).toMatchObject({ ok: false, code: 'GOOGLE_ACCOUNT_NOT_LINKED' });
    expect(cookie).not.toHaveBeenCalled();
  });

  it('answers with a code when the 2FA code is wrong', async () => {
    authService.verifyTotpLogin.mockRejectedValue(
      new UnauthorizedException('Invalid verification code'),
    );

    const result = await controller.verifyTotpLogin({ challengeToken: 't', code: '000000' }, response);

    expect(result).toEqual({
      ok: false,
      code: 'TOTP_VERIFICATION_FAILED',
      message: 'Invalid verification code',
    });
    expect(cookie).not.toHaveBeenCalled();
  });

  it('still throws errors that are not a failed login', async () => {
    authService.loginWithGoogle.mockRejectedValue(
      new ServiceUnavailableException('Google authentication is not configured'),
    );

    await expect(controller.googleLogin({ credential: 'id-token' }, response)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
