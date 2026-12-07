import {
  Body,
  Controller,
  Patch,
  Post,
  Res,
  HttpStatus,
  HttpCode,
  Get,
  Req,
  UseGuards,
  UseFilters,
  NotFoundException,
} from '@nestjs/common';
import type { CookieOptions, Response } from 'express';

import { AuthService } from './auth.service.js';
import { ExpectedFailureFilter } from './expected-failure.filter.js';
import { JwtAuthGuard, OptionalJwtAuthGuard } from './jwt-auth.guard.js';
import type { AuthenticatedRequest } from './jwt-auth.guard.js';
import { CurrentUserId } from '../handshake/decorators/current-user-id.decorator.js';

import { StartEmailChangeDto } from './dto/start-email-change.dto.js';
import { VerifyEmailChangeDto } from './dto/verify-email-change.dto.js';
import { RequestPasswordResetDto } from './dto/request-password-reset.dto.js';
import { VerifyPasswordResetDto } from './dto/verify-password-reset.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';

import { StartRegistrationDto } from './dto/start-registration.dto.js';
import { RequestVerificationDto } from './dto/request-verification.dto.js';
import { VerifyRegistrationDto } from './dto/verify-registration.dto.js';
import { FinishRegistrationDto } from './dto/finish-registration.dto.js';

import { GoogleCredentialDto } from './dto/google-credential.dto.js';
import { SetupTotpDto } from './dto/setup-totp.dto.js';
import { VerifyTotpSetupDto } from './dto/verify-totp-setup.dto.js';
import { VerifyTotpLoginDto } from './dto/verify-totp-login.dto.js';
import { DisableTotpDto } from './dto/disable-totp.dto.js';
import { RegenerateRecoveryCodesDto } from './dto/regenerate-recovery-codes.dto.js';

import { ChangePasswordDto } from './dto/change-password.dto.js';
import { LoginDto } from './dto/login.dto.js';

const COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
};
const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

@Controller('auth')
@UseFilters(ExpectedFailureFilter)
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Moves the token from the answer into the cookie.
  // A 2FA challenge has no token yet, so it goes back unchanged.
  private startSession<T extends object>(response: Response, result: T) {
    if (!('accessToken' in result)) {
      return result;
    }

    const { accessToken, ...body } = result;
    response.cookie('access_token', accessToken, {
      ...COOKIE_OPTIONS,
      maxAge: COOKIE_MAX_AGE,
    });
    return body;
  }

  @HttpCode(HttpStatus.OK)
  @Post('google/link')
  @UseGuards(JwtAuthGuard)
  linkGoogle(
    @CurrentUserId() userId: number,
    @Body() data: GoogleCredentialDto,
  ) {
    return this.authService.linkGoogleAccount(
      userId,
      data.credential,
      data.currentPassword,
      data.code,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('register/start')
  startRegistration(@Body() data: StartRegistrationDto) {
    return this.authService.startRegistration(data);
  }

  @HttpCode(HttpStatus.OK)
  @Post('register/contact')
  requestVerification(@Body() data: RequestVerificationDto) {
    return this.authService.requestVerification(data);
  }

  @HttpCode(HttpStatus.OK)
  @Post('register/verify')
  verifyRegistration(@Body() data: VerifyRegistrationDto) {
    return this.authService.verifyRegistration(data);
  }

  @HttpCode(HttpStatus.OK)
  @Post('register/finish')
  async finishRegistration(
    @Body() data: FinishRegistrationDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.startSession(
      response,
      await this.authService.finishRegistration(data),
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(
    @Body() data: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.startSession(
      response,
      await this.authService.validateCredentials(data),
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('logout')
  @UseGuards(OptionalJwtAuthGuard)
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (request.user) await this.authService.logout(request.user.sub);
    response.clearCookie('access_token', COOKIE_OPTIONS);

    return {
      message: 'Logged out successfully',
    };
  }

  @Get('me')
  @UseGuards(OptionalJwtAuthGuard)
  async getCurrentUser(@Req() request: AuthenticatedRequest) {
    if (!request.user) return null;

    try {
      return await this.authService.getCurrentUser(request.user.sub);
    } catch (error) {
      if (error instanceof NotFoundException) return null;
      throw error;
    }
  }

  @HttpCode(HttpStatus.OK)
  @Post('google/login')
  async googleLogin(
    @Body() data: GoogleCredentialDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.startSession(
      response,
      await this.authService.loginWithGoogle(data.credential),
    );
  }

  @Get('security')
  @UseGuards(JwtAuthGuard)
  getSecuritySettings(@CurrentUserId() userId: number) {
    return this.authService.getSecuritySettings(userId);
  }

  @Patch('password')
  @UseGuards(JwtAuthGuard)
  async changePassword(
    @CurrentUserId() userId: number,
    @Body() data: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.startSession(
      response,
      await this.authService.changePassword(userId, data),
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('2fa/totp/setup')
  @UseGuards(JwtAuthGuard)
  setupTotp(@CurrentUserId() userId: number, @Body() data: SetupTotpDto) {
    return this.authService.setupTotp(userId, data.currentPassword);
  }

  @HttpCode(HttpStatus.OK)
  @Post('2fa/totp/verify-setup')
  @UseGuards(JwtAuthGuard)
  verifyTotpSetup(
    @CurrentUserId() userId: number,
    @Body() data: VerifyTotpSetupDto,
  ) {
    return this.authService.verifyTotpSetup(userId, data.token, data.code);
  }

  @HttpCode(HttpStatus.OK)
  @Post('2fa/totp/disable')
  @UseGuards(JwtAuthGuard)
  disableTotp(@CurrentUserId() userId: number, @Body() data: DisableTotpDto) {
    return this.authService.disableTotp(
      userId,
      data.currentPassword,
      data.code,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('2fa/totp/regenerate-recovery')
  @UseGuards(JwtAuthGuard)
  regenerateRecoveryCodes(
    @CurrentUserId() userId: number,
    @Body() data: RegenerateRecoveryCodesDto,
  ) {
    return this.authService.regenerateRecoveryCodes(
      userId,
      data.currentPassword,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('2fa/totp/login/verify')
  async verifyTotpLogin(
    @Body() data: VerifyTotpLoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.startSession(
      response,
      await this.authService.verifyTotpLogin(data.challengeToken, data.code),
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('email/change/start')
  @UseGuards(JwtAuthGuard)
  startEmailChange(
    @CurrentUserId() userId: number,
    @Body() data: StartEmailChangeDto,
  ) {
    return this.authService.startEmailChange(
      userId,
      data.email,
      data.currentPassword,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('email/change/verify')
  @UseGuards(JwtAuthGuard)
  verifyEmailChange(
    @CurrentUserId() userId: number,
    @Body() data: VerifyEmailChangeDto,
  ) {
    return this.authService.verifyEmailChange(userId, data.code);
  }

  @HttpCode(HttpStatus.OK)
  @Post('password/reset/request')
  requestPasswordReset(@Body() data: RequestPasswordResetDto) {
    return this.authService.requestPasswordReset(data);
  }

  @HttpCode(HttpStatus.OK)
  @Post('password/reset/verify')
  verifyPasswordReset(@Body() data: VerifyPasswordResetDto) {
    return this.authService.verifyPasswordReset(data);
  }

  @HttpCode(HttpStatus.OK)
  @Post('password/reset')
  resetPassword(@Body() data: ResetPasswordDto) {
    return this.authService.resetPassword(data);
  }
}
