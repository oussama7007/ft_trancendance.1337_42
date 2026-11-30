import { Body, Controller, Patch, Post, Res, HttpStatus, HttpCode, HttpException, Get, Req, UseGuards, UseFilters, NotFoundException } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { ValidationFailureFilter } from './validation-failure.filter.js';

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
import { JwtAuthGuard, OptionalJwtAuthGuard } from './jwt-auth.guard.js';
import type { AuthenticatedRequest } from './jwt-auth.guard.js';

import type { Response } from 'express';

const EXPECTED_FAILURE_STATUSES = new Set<number>([
    HttpStatus.BAD_REQUEST,
    HttpStatus.UNAUTHORIZED,
    HttpStatus.CONFLICT,
    HttpStatus.TOO_MANY_REQUESTS,
]);

const DEFAULT_FAILURE_CODES: Record<number, string> = {
    [HttpStatus.BAD_REQUEST]: 'INVALID_REQUEST',
    [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
    [HttpStatus.CONFLICT]: 'CONFLICT',
    [HttpStatus.TOO_MANY_REQUESTS]: 'TOO_MANY_REQUESTS',
};

export type ExpectedFailure = {
    ok: false;
    status: number;
    code: string;
    message: string;
};

function isExpectedFailure(value: unknown): value is ExpectedFailure {
    return (
        typeof value === 'object' &&
        value !== null &&
        'ok' in value &&
        value.ok === false
    );
}

@Controller('auth')
export class AuthController {

  constructor(private readonly authService: AuthService) {}


    private setAccessCookie(
    response: Response,
    accessToken: string,
) {
    response.cookie('access_token', accessToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
        path: '/',
    });
}

    private async expected<T>(
    action: () => Promise<T>,
    fallbackCode?: string,
): Promise<T | ExpectedFailure> {
    try {
        return await action();
    } catch (error) {
        if (
            !(error instanceof HttpException) ||
            !EXPECTED_FAILURE_STATUSES.has(error.getStatus())
        ) {
            throw error;
        }

        const status = error.getStatus();
        const body = error.getResponse();
        const details: { code?: unknown; message?: unknown } =
            typeof body === 'object' && body !== null ? body : {};

        return {
            ok: false,
            status,
            code:
                typeof details.code === 'string'
                    ? details.code
                    : fallbackCode ?? DEFAULT_FAILURE_CODES[status],
            message:
                typeof details.message === 'string'
                    ? details.message
                    : error.message,
        };
    }
}

@HttpCode(HttpStatus.OK)
@Post('google/link')
@UseGuards(JwtAuthGuard)
linkGoogle(
    @Req() request: AuthenticatedRequest,
    @Body() data: GoogleCredentialDto,
) {
    return this.expected(() =>
        this.authService.linkGoogleAccount(
            request.user!.sub,
            data.credential,
            data.currentPassword,
            data.code,
        ),
    );
}

  @HttpCode(HttpStatus.OK)
  @Post('register/start')
  @UseFilters(ValidationFailureFilter)
  startRegistration(@Body() data: StartRegistrationDto) {
    return this.authService.startRegistration(data);
  }

  @HttpCode(HttpStatus.OK)
  @Post('register/contact')
  requestVerification(@Body() data: RequestVerificationDto) {
    return this.expected(() => this.authService.requestVerification(data));
  }

  @HttpCode(HttpStatus.OK)
  @Post('register/verify')
  verifyRegistration(@Body() data: VerifyRegistrationDto) {
    return this.expected(() => this.authService.verifyRegistration(data));
  }

  @HttpCode(HttpStatus.OK)
  @Post('register/finish')
  async finishRegistration(
              @Body() data: FinishRegistrationDto,
          @Res({ passthrough: true }) response: Response,
      ) {
          const result = await this.expected(() =>
              this.authService.finishRegistration(data),
          );

          if (isExpectedFailure(result)) {
              return result;
          }

          response.cookie('access_token', result.accessToken, {
              httpOnly: true,
              secure: true,
              sameSite: 'lax',
              maxAge: 7 * 24 * 60 * 60 * 1000,
              path: '/',
          });

          return {
              user: result.user,
              message: result.message,
          };
      }


@HttpCode(HttpStatus.OK)
@Post('login')
async login(
    @Body() data: LoginDto,
    @Res({ passthrough: true }) response: Response,
) {
    const result = await this.expected(
        () => this.authService.validateCredentials(data),
        'INVALID_CREDENTIALS',
    );

    if ('accessToken' in result) {
        this.setAccessCookie(response, result.accessToken);

        return {
            requiresTwoFactor: false,
            user: result.user,
        };
    }

    return result;
}

  @HttpCode(HttpStatus.OK)
  @Post('logout')
  logout(@Res({ passthrough: true }) response: Response) {
      response.clearCookie('access_token', {
          httpOnly: true,
          secure: true,
          sameSite: 'lax',
          path: '/',
      });

      return {
          message: 'Logged out successfully',
      };
  }



  @Get('me')
  @UseGuards(OptionalJwtAuthGuard)
  async getCurrentUser(@Req() request: AuthenticatedRequest) {
    if (!request.user)
      return null;

    try {
      return await this.authService.getCurrentUser(request.user.sub);
    } catch (error) {
      if (error instanceof NotFoundException)
        return null;
      throw error;
    }
  }





@HttpCode(HttpStatus.OK)
@Post('google/login')
async googleLogin(
    @Body() data: GoogleCredentialDto,
    @Res({ passthrough: true }) response: Response,
) {
    const result = await this.expected(
        () => this.authService.loginWithGoogle(data.credential),
        'GOOGLE_LOGIN_FAILED',
    );

    if ('accessToken' in result) {
        this.setAccessCookie(response, result.accessToken);

        return {
            requiresTwoFactor: false,
            user: result.user,
        };
    }

    return result;
}


@Get('security')
@UseGuards(JwtAuthGuard)
getSecuritySettings(
    @Req() request: AuthenticatedRequest,
) {
    return this.authService.getSecuritySettings(
        request.user!.sub,
    );
}





  @Patch('password')
@UseGuards(JwtAuthGuard)
async changePassword(
    @Req() request: AuthenticatedRequest,
    @Body() data: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
) {
    const result = await this.expected(() =>
        this.authService.changePassword(
            request.user!.sub,
            data,
        ),
    );

    if (isExpectedFailure(result)) {
        return result;
    }

    this.setAccessCookie(response, result.accessToken);

    return {
        message: result.message,
    };
}

@HttpCode(HttpStatus.OK)
@Post('2fa/totp/setup')
@UseGuards(JwtAuthGuard)
setupTotp(
    @Req() request: AuthenticatedRequest,
    @Body() data: SetupTotpDto,
) {
    return this.expected(() =>
        this.authService.setupTotp(
            request.user!.sub,
            data.currentPassword,
        ),
    );
}

@HttpCode(HttpStatus.OK)
@Post('2fa/totp/verify-setup')
@UseGuards(JwtAuthGuard)
verifyTotpSetup(
    @Req() request: AuthenticatedRequest,
    @Body() data: VerifyTotpSetupDto,
) {
    return this.expected(() =>
        this.authService.verifyTotpSetup(
            request.user!.sub,
            data.token,
            data.code,
        ),
    );
}

@HttpCode(HttpStatus.OK)
@Post('2fa/totp/disable')
@UseGuards(JwtAuthGuard)
disableTotp(
    @Req() request: AuthenticatedRequest,
    @Body() data: DisableTotpDto,
) {
    return this.expected(() =>
        this.authService.disableTotp(
            request.user!.sub,
            data.currentPassword,
            data.code,
        ),
    );
}

@HttpCode(HttpStatus.OK)
@Post('2fa/totp/regenerate-recovery')
@UseGuards(JwtAuthGuard)
regenerateRecoveryCodes(
    @Req() request: AuthenticatedRequest,
    @Body() data: RegenerateRecoveryCodesDto,
) {
    return this.expected(() =>
        this.authService.regenerateRecoveryCodes(
            request.user!.sub,
            data.currentPassword,
        ),
    );
}

@HttpCode(HttpStatus.OK)
@Post('2fa/totp/login/verify')
async verifyTotpLogin(
    @Body() data: VerifyTotpLoginDto,
    @Res({ passthrough: true }) response: Response,
) {
    const result = await this.expected(
        () =>
            this.authService.verifyTotpLogin(
                data.challengeToken,
                data.code,
            ),
        'TOTP_VERIFICATION_FAILED',
    );

    if (isExpectedFailure(result)) {
        return result;
    }

    this.setAccessCookie(response, result.accessToken);

    return {
        user: result.user,
    };
}


@HttpCode(HttpStatus.OK)
@Post('email/change/start')
@UseGuards(JwtAuthGuard)
startEmailChange(
    @Req() request: AuthenticatedRequest,
    @Body() data: StartEmailChangeDto,
) {
    return this.expected(() =>
        this.authService.startEmailChange(
            request.user!.sub,
            data.email,
            data.currentPassword,
        ),
    );
}


@HttpCode(HttpStatus.OK)
@Post('email/change/verify')
@UseGuards(JwtAuthGuard)
verifyEmailChange(
    @Req() request: AuthenticatedRequest,
    @Body() data: VerifyEmailChangeDto,
) {
    return this.expected(() =>
        this.authService.verifyEmailChange(
            request.user!.sub,
            data.code,
        ),
    );
}

@HttpCode(HttpStatus.OK)
@Post('password/reset/request')
requestPasswordReset(@Body() data: RequestPasswordResetDto) {
    return this.expected(() => this.authService.requestPasswordReset(data));
}

@HttpCode(HttpStatus.OK)
@Post('password/reset/verify')
verifyPasswordReset(@Body() data: VerifyPasswordResetDto) {
    return this.expected(() => this.authService.verifyPasswordReset(data));
}

@HttpCode(HttpStatus.OK)
@Post('password/reset')
resetPassword(@Body() data: ResetPasswordDto) {
    return this.expected(() => this.authService.resetPassword(data));
}
}