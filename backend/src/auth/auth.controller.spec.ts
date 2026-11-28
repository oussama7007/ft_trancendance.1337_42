import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response } from 'express';

import { AuthController } from './auth.controller.js';
import type { AuthService } from './auth.service.js';

describe('AuthController - answers for expected failures', () => {
  const authService = {
    validateCredentials: vi.fn(),
    loginWithGoogle: vi.fn(),
    verifyTotpLogin: vi.fn(),
    verifyRegistration: vi.fn(),
    requestVerification: vi.fn(),
    finishRegistration: vi.fn(),
    requestPasswordReset: vi.fn(),
    changePassword: vi.fn(),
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
      status: 401,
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
      status: 401,
      code: 'TOTP_VERIFICATION_FAILED',
      message: 'Invalid verification code',
    });
    expect(cookie).not.toHaveBeenCalled();
  });

  it('answers with status 400 in the body when the sign-up code is wrong', async () => {
    authService.verifyRegistration.mockRejectedValue(
      new BadRequestException('Invalid verification code'),
    );

    const result = await controller.verifyRegistration({ sessionId: 's', code: '000000' });

    expect(result).toEqual({
      ok: false,
      status: 400,
      code: 'INVALID_REQUEST',
      message: 'Invalid verification code',
    });
  });

  it('keeps the original status for an email already registered and for a cooldown', async () => {
    authService.requestVerification.mockRejectedValueOnce(
      new ConflictException('This contact is already registered'),
    );
    authService.requestVerification.mockRejectedValueOnce(
      new HttpException('Please wait before requesting another code', HttpStatus.TOO_MANY_REQUESTS),
    );

    const data = { sessionId: 's', email: 'user@example.com' };

    await expect(controller.requestVerification(data)).resolves.toMatchObject({ ok: false, status: 409, code: 'CONFLICT' });
    await expect(controller.requestVerification(data)).resolves.toMatchObject({ ok: false, status: 429, code: 'TOO_MANY_REQUESTS' });
  });

  it('does not set a cookie when finishing the sign-up fails', async () => {
    authService.finishRegistration.mockRejectedValue(
      new BadRequestException('Verify your email first'),
    );

    const result = await controller.finishRegistration({ sessionId: 's', password: 'Abcdef1!' }, response);

    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(cookie).not.toHaveBeenCalled();
  });

  it('answers with a code when the current password is wrong', async () => {
    authService.changePassword.mockRejectedValue(
      new UnauthorizedException('Current password is incorrect'),
    );

    const result = await controller.changePassword(
      { user: { sub: 1 } } as never,
      { currentPassword: 'x', newPassword: 'Abcdef1!' },
    );

    expect(result).toMatchObject({ ok: false, status: 401, message: 'Current password is incorrect' });
  });

  it('passes a successful answer through unchanged', async () => {
    authService.requestPasswordReset.mockResolvedValue({ message: 'sent', expiresInSeconds: 300 });

    await expect(controller.requestPasswordReset({ email: 'user@example.com' })).resolves.toEqual({
      message: 'sent',
      expiresInSeconds: 300,
    });
  });

  it('still throws a 404, which is not an expected user mistake', async () => {
    authService.verifyRegistration.mockRejectedValue(
      new NotFoundException('Registration session not found'),
    );

    await expect(controller.verifyRegistration({ sessionId: 's', code: '000000' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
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
