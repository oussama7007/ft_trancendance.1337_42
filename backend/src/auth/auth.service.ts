import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  HttpException,
  UnauthorizedException,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';

import { EmailChangeChallenge } from './email-change-challenge.entity.js';
import { PasswordResetToken } from './password-reset-challenge.entity.js';
import { TotpEnrollment } from './totp-enrollment.entity.js';
import { TotpLoginChallenge } from './totp-login-challenge.entity.js';
import { TotpRecoveryCode } from './totp-recovery-code.entity.js';
import { TotpService } from './totp.service.js';

import { ChangePasswordDto } from './dto/change-password.dto.js';
import { RequestPasswordResetDto } from './dto/request-password-reset.dto.js';
import { VerifyPasswordResetDto } from './dto/verify-password-reset.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { LessThan, MoreThan, QueryFailedError, Repository } from 'typeorm';

import * as bcrypt from 'bcrypt';
import { LoginDto } from './dto/login.dto.js';

import { RegistrationSession } from './registration-session-entity.js';
import { User, toPublicUser } from './user.entity.js';
import { StartRegistrationDto } from './dto/start-registration.dto.js';
import { RequestVerificationDto } from './dto/request-verification.dto.js';
import { VerifyRegistrationDto } from './dto/verify-registration.dto.js';
import { FinishRegistrationDto } from './dto/finish-registration.dto.js';

import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { safeEqual, sha256 } from './hash.js';

import { OAuth2Client } from 'google-auth-library';

import { MailService } from '../mail/mail.service.js';

const VERIFICATION_RESEND_COOLDOWN_MS = 2 * 60 * 1000; //
const TOTP_LOGIN_CHALLENGE_TTL_MS = 5 * 60 * 1000;
const TOTP_MAX_ATTEMPTS = 5;
const RECOVERY_CODE_COUNT = 8;
const REGISTRATION_MAX_ATTEMPTS = 5;

// Postgres "unique_violation": two requests saved the same value at once.
function isUniqueViolation(error: unknown): boolean {
  return error instanceof QueryFailedError && (error.driverError as { code?: string })?.code === '23505';
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(RegistrationSession)
    private readonly registrationSessionRepository: Repository<RegistrationSession>,

    @InjectRepository(EmailChangeChallenge)
    private readonly emailChangeChallengeRepository: Repository<EmailChangeChallenge>,

    @InjectRepository(PasswordResetToken)
    private readonly passwordResetTokenRepository: Repository<PasswordResetToken>,

    @InjectRepository(TotpEnrollment)
    private readonly totpEnrollmentRepository: Repository<TotpEnrollment>,

    @InjectRepository(TotpLoginChallenge)
    private readonly totpLoginChallengeRepository: Repository<TotpLoginChallenge>,

    @InjectRepository(TotpRecoveryCode)
    private readonly totpRecoveryCodeRepository: Repository<TotpRecoveryCode>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    private readonly jwtService: JwtService,

    private readonly mailService: MailService,

    private readonly totpService: TotpService,
  ) {}

  // Finds the logged-in user. When a password is given, also checks it:
  // sensitive actions ask for the current password again.
  private async requireUser(userId: number, currentPassword?: string) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (
      currentPassword !== undefined &&
      !(await bcrypt.compare(currentPassword, user.passwordHash))
    ) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    return user;
  }

  private async verifyGoogleCredential(credential?: string) {
    const clientId = process.env.GOOGLE_CLIENT_ID;

    if (!clientId) {
      throw new ServiceUnavailableException(
        'Google authentication is not configured',
      );
    }

    try {
      const client = new OAuth2Client(clientId);
      let payload;

      if (credential) {
        const ticket = await client.verifyIdToken({
          idToken: credential,
          audience: clientId,
        });
        payload = ticket.getPayload();
      } else {
        throw new BadRequestException('Google credential is missing');
      }

      if (
        !payload ||
        !payload.sub ||
        !payload.email ||
        payload.email_verified !== true
      ) {
        throw new UnauthorizedException('Google account could not be verified');
      }

      return {
        googleId: payload.sub,
        googleEmail: payload.email,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      console.error('Google verification error:', error);
      throw new UnauthorizedException('Invalid Google credential');
    }
  }

  async linkGoogleAccount(
    userId: number,
    credential?: string,
    currentPassword?: string,
    code?: string,
  ) {
    const user = await this.requireUser(userId, currentPassword ?? '');

    if (user.totpEnabled) {
      const validTotp = await this.verifyTotpCodeForReauth(user, code);

      if (!validTotp) {
        throw new UnauthorizedException('Invalid verification code');
      }
    }

    const identity = await this.verifyGoogleCredential(credential);

    const existingUser = await this.userRepository.findOne({
      where: { googleId: identity.googleId },
    });

    if (existingUser && existingUser.id !== userId) {
      throw new ConflictException(
        'This Google account is already connected to another user',
      );
    }

    user.googleId = identity.googleId;
    user.googleEmail = identity.googleEmail;

    await this.userRepository.save(user);

    return {
      message: 'Google account connected successfully',
    };
  }

  private async verifyTotpCodeForReauth(
    user: {
      totpEnabled: boolean;
      totpSecretEncrypted: string | null;
      id: number;
    },
    code?: string,
  ): Promise<boolean> {
    if (!user.totpEnabled || !user.totpSecretEncrypted || !code) {
      return false;
    }

    const secret = this.totpService.decryptSecret(user.totpSecretEncrypted);

    if (this.totpService.verifyToken(secret, code)) {
      return true;
    }

    return this.consumeRecoveryCode(user.id, code);
  }

  private async consumeRecoveryCode(
    userId: number,
    code: string,
  ): Promise<boolean> {
    const normalized = code.trim().replace(/\s+/g, '').toUpperCase();

    if (!/^[0-9A-F]{32}$/.test(normalized)) {
      return false;
    }

    const result = await this.totpRecoveryCodeRepository.update(
      {
        userId,
        codeHash: sha256(normalized),
        used: false,
      },
      { used: true, usedAt: new Date() },
    );

    return (result.affected ?? 0) > 0;
  }

  private async issueAuthenticatedSession(user: User) {
    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      sessionVersion: user.sessionVersion || 0,
    });

    return {
      requiresTwoFactor: false,
      accessToken,
      user: toPublicUser(user),
    };
  }

  private async completeLogin(user: User) {
    if (user.totpEnabled) {
      return this.createTotpLoginChallenge(user.id);
    }

    return this.issueAuthenticatedSession(user);
  }

  // A new sessionVersion makes every token issued before it invalid,
  // and the chat closes the sockets of the old sessions.
  async logout(userId: number) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) return;
    user.sessionVersion = (user.sessionVersion || 0) + 1;
    await this.userRepository.save(user);
  }

  async changePassword(userId: number, data: ChangePasswordDto) {
    const user = await this.requireUser(userId, data.currentPassword);

    if (data.currentPassword === data.newPassword) {
      throw new BadRequestException('New password must be different');
    }

    user.passwordHash = await bcrypt.hash(data.newPassword, 12);
    user.sessionVersion = (user.sessionVersion || 0) + 1;

    const savedUser = await this.userRepository.save(user);
    const { accessToken } = await this.issueAuthenticatedSession(savedUser);

    return {
      message: 'Password updated successfully',
      accessToken,
    };
  }

  async startEmailChange(
    userId: number,
    newEmail: string,
    currentPassword: string,
  ) {
    const user = await this.requireUser(userId, currentPassword);

    const normalizedCurrentEmail = user.email.trim().toLowerCase();
    const normalizedPendingEmail = newEmail.trim().toLowerCase();

    if (normalizedPendingEmail === normalizedCurrentEmail) {
      throw new BadRequestException('This is already your current email');
    }

    const existingUser = await this.userRepository.findOne({
      where: { email: normalizedPendingEmail },
    });

    if (existingUser) {
      throw new ConflictException(
        'This email is already used by another account',
      );
    }

    const now = Date.now();
    let challenge = await this.emailChangeChallengeRepository.findOne({
      where: { userId },
    });

    if (
      challenge &&
      challenge.expiresAt.getTime() > now &&
      now - (challenge.expiresAt.getTime() - 5 * 60 * 1000) <
        VERIFICATION_RESEND_COOLDOWN_MS
    ) {
      throw new HttpException(
        'Please wait before requesting another code',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = randomInt(10000000, 100000000).toString();
    const expiresAt = new Date(now + 5 * 60 * 1000);

    if (!challenge) {
      challenge = this.emailChangeChallengeRepository.create({
        userId,
        pendingEmail: normalizedPendingEmail,
        codeHash: '',
        expiresAt,
        attempts: 0,
      });
    }

    challenge.pendingEmail = normalizedPendingEmail;
    challenge.codeHash = sha256(`${userId}:${code}`);
    challenge.expiresAt = expiresAt;
    challenge.attempts = 0;

    await this.emailChangeChallengeRepository.save(challenge);

    try {
      await this.mailService.sendEmailChangeCode(normalizedPendingEmail, code);
    } catch {
      await this.emailChangeChallengeRepository.delete({ userId });
      throw new ServiceUnavailableException(
        'Could not send verification email',
      );
    }

    return {
      message: 'Verification code sent',
      expiresInSeconds: 300,
    };
  }

  async verifyEmailChange(userId: number, code: string) {
    const challenge = await this.emailChangeChallengeRepository.findOne({
      where: { userId },
    });

    if (!challenge) {
      throw new BadRequestException('No email change request was found');
    }

    if (challenge.expiresAt.getTime() < Date.now()) {
      await this.emailChangeChallengeRepository.delete(challenge.id);
      throw new BadRequestException('Verification code has expired');
    }

    if (challenge.attempts >= 5) {
      await this.emailChangeChallengeRepository.delete(challenge.id);
      throw new BadRequestException(
        'Too many incorrect attempts. Request a new code.',
      );
    }

    const isValid = safeEqual(challenge.codeHash, sha256(`${userId}:${code}`));

    if (!isValid) {
      challenge.attempts += 1;

      if (challenge.attempts >= 5) {
        await this.emailChangeChallengeRepository.delete(challenge.id);
      } else {
        await this.emailChangeChallengeRepository.save(challenge);
      }

      throw new BadRequestException('Invalid verification code');
    }

    const user = await this.requireUser(userId);

    const existingUser = await this.userRepository.findOne({
      where: { email: challenge.pendingEmail },
    });

    if (existingUser && existingUser.id !== userId) {
      await this.emailChangeChallengeRepository.delete(challenge.id);
      throw new ConflictException('This email is already used');
    }

    const oldEmail = user.email;
    user.email = challenge.pendingEmail;
    await this.userRepository.save(user).catch((error) => {
      if (isUniqueViolation(error)) throw new ConflictException('This email is already used');
      throw error;
    });
    await this.emailChangeChallengeRepository.delete(challenge.id);

    try {
      await this.mailService.sendEmailChangeCompleted(oldEmail, user.email);
    } catch {}

    return {
      email: user.email,
      message: 'Email updated successfully',
    };
  }

  // Finds a user who already has this email or this Google account.
  private findRegisteredUser(email: string, googleId?: string | null) {
    return this.userRepository.findOne({
      where: googleId ? [{ email }, { googleId }] : { email },
    });
  }

  async startRegistration({ credential, ...profile }: StartRegistrationDto) {
    const session = this.registrationSessionRepository.create({
      ...profile,
      token: randomUUID(),
    });

    // Sign up with Google: Google already verified the email, so the session
    // starts verified and the email code step is skipped.
    if (credential) {
      const identity = await this.verifyGoogleCredential(credential);
      const email = identity.googleEmail.trim().toLowerCase();

      if (await this.findRegisteredUser(email, identity.googleId))
        throw new ConflictException('This contact is already registered');

      session.email = email;
      session.googleId = identity.googleId;
      session.isVerified = true;
    }

    const savedSession = await this.registrationSessionRepository.save(session);

    return {
      sessionId: savedSession.token,
      message: 'Registration started',
    };
  }

  async requestVerification(data: RequestVerificationDto) {
    const session = await this.registrationSessionRepository.findOne({
      where: { token: data.sessionId },
    });

    if (!session) throw new NotFoundException('Registration session not found');

    const email = data.email.trim().toLowerCase();

    const existingUser = await this.userRepository.findOne({
      where: { email },
    });

    if (existingUser)
      throw new ConflictException('This contact is already registered');

    // The wait is per address, not per session: a new session cannot send
    // another code to the same inbox. A code lives 5 minutes, so it was sent
    // in the last 2 minutes if it still has more than 3 minutes to live.
    const recentlySent = await this.registrationSessionRepository.exists({
      where: {
        email,
        verificationCodeExpiresAt: MoreThan(
          new Date(Date.now() + 5 * 60 * 1000 - VERIFICATION_RESEND_COOLDOWN_MS),
        ),
      },
    });

    if (recentlySent) {
      throw new HttpException(
        'Please wait before requesting another code',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = randomInt(0, 1000000).toString().padStart(6, '0');

    session.email = email;
    session.verificationCode = sha256(`registration:${session.token}:${code}`);
    session.verificationCodeExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    session.verificationAttempts = 0;
    session.isVerified = false;
    // A typed email replaces the Google one, so the Google link is dropped.
    session.googleId = null;

    await this.registrationSessionRepository.save(session);

    try {
      await this.mailService.sendVerificationCode(email, code);
    } catch {
      // No code was sent, so no wait applies: the user can try again now.
      await this.registrationSessionRepository.update(
        { id: session.id },
        { verificationCode: null, verificationCodeExpiresAt: null },
      );
      throw new ServiceUnavailableException('Could not send verification email');
    }

    return {
      sessionId: session.token,
      message: 'Verification code generated',
    };
  }

  async verifyRegistration(data: VerifyRegistrationDto) {
    const session = await this.registrationSessionRepository.findOne({
      where: { token: data.sessionId },
    });

    if (!session) throw new NotFoundException('Registration session not found');

    if (!session.verificationCode || !session.verificationCodeExpiresAt)
      throw new BadRequestException('Request a verification code first');

    if (session.verificationCodeExpiresAt.getTime() < Date.now())
      throw new BadRequestException('Verification code has expired');

    const counted = await this.registrationSessionRepository.increment(
      {
        id: session.id,
        verificationAttempts: LessThan(REGISTRATION_MAX_ATTEMPTS),
      },
      'verificationAttempts',
      1,
    );
    if (!counted.affected) {
      throw new BadRequestException(
        'Too many incorrect attempts. Please request a new code.',
      );
    }

    const isValid = safeEqual(
      session.verificationCode,
      sha256(`registration:${session.token}:${data.code}`),
    );

    if (!isValid) {
      throw new BadRequestException('Invalid verification code');
    }

    await this.registrationSessionRepository.update(
      { id: session.id },
      {
        isVerified: true,
        verificationCode: null,
        verificationCodeExpiresAt: null,
        verificationAttempts: 0,
      },
    );

    return {
      sessionId: session.token,
      message: 'Contact verified successfully',
    };
  }

  async finishRegistration(data: FinishRegistrationDto) {
    const session = await this.registrationSessionRepository.findOne({
      where: { token: data.sessionId },
    });

    if (!session) throw new NotFoundException('Registration session not found');

    if (!session.isVerified || !session.email)
      throw new BadRequestException('Verify your email first');

    if (await this.findRegisteredUser(session.email, session.googleId))
      throw new ConflictException('This contact is already registered');

    const passwordHash = await bcrypt.hash(data.password, 12);

    const user = this.userRepository.create({
      firstName: session.firstName,
      lastName: session.lastName,
      dateOfBirth: session.dateOfBirth,
      gender: session.gender,

      email: session.email,
      passwordHash,

      // After a Google sign-up the account is linked to Google from the start.
      googleId: session.googleId,
      googleEmail: session.googleId ? session.email : null,
    });

    const savedUser = await this.userRepository.save(user).catch((error) => {
      if (isUniqueViolation(error)) throw new ConflictException('This contact is already registered');
      throw error;
    });
    const login = await this.issueAuthenticatedSession(savedUser);
    await this.registrationSessionRepository.delete(session.id);

    return { ...login, message: 'Registration completed successfully' };
  }

  async getCurrentUser(userId: number) {
    return toPublicUser(await this.requireUser(userId));
  }

  async loginWithGoogle(credential?: string) {
    const identity = await this.verifyGoogleCredential(credential);

    const user = await this.userRepository.findOne({
      where: { googleId: identity.googleId },
    });

    if (!user) {
      const emailUser = await this.userRepository.findOne({
        where: { email: identity.googleEmail.trim().toLowerCase() },
      });

      if (!emailUser) {
        throw new UnauthorizedException({
          code: 'GOOGLE_ACCOUNT_NOT_REGISTERED',
          message: 'This Google email is not registered in iRent',
        });
      }

      throw new UnauthorizedException({
        code: 'GOOGLE_ACCOUNT_NOT_LINKED',
        message: 'This Google account is not linked to your iRent account',
      });
    }

    return this.completeLogin(user);
  }

  async requestPasswordReset(data: RequestPasswordResetDto) {
    const user = await this.userRepository.findOne({
      where: { email: data.email.trim().toLowerCase() },
    });

    if (!user) {
      throw new BadRequestException('Email not found in our system');
    }

    const now = Date.now();
    let challenge = await this.passwordResetTokenRepository.findOne({
      where: { userId: user.id },
    });

    if (
      challenge &&
      challenge.expiresAt.getTime() > now &&
      !challenge.used &&
      now - challenge.createdAt.getTime() < VERIFICATION_RESEND_COOLDOWN_MS
    ) {
      // The answer says how long the wait still is, so the page can show it.
      const waitMs =
        VERIFICATION_RESEND_COOLDOWN_MS - (now - challenge.createdAt.getTime());

      throw new HttpException(
        {
          message: 'Please wait before requesting another code',
          retryAfterSeconds: Math.ceil(waitMs / 1000),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = randomInt(100000, 1000000).toString();
    const expiresAt = new Date(now + 5 * 60 * 1000);

    if (!challenge) {
      challenge = this.passwordResetTokenRepository.create({
        userId: user.id,
        tokenHash: '',
        expiresAt,
        used: false,
      });
    }

    challenge.tokenHash = sha256(`${user.id}:${code}`);
    challenge.grantHash = null;
    challenge.expiresAt = expiresAt;
    challenge.used = false;
    challenge.attempts = 0;
    challenge.createdAt = new Date(now);

    await this.passwordResetTokenRepository.save(challenge);

    try {
      await this.mailService.sendPasswordResetCode(user.email, code);
    } catch {
      await this.passwordResetTokenRepository.delete({ userId: user.id });
      throw new ServiceUnavailableException(
        'Could not send password reset email',
      );
    }

    return {
      message: 'If this email exists, a reset code will be sent',
      expiresInSeconds: 300,
      retryAfterSeconds: VERIFICATION_RESEND_COOLDOWN_MS / 1000,
    };
  }

  async verifyPasswordReset(data: VerifyPasswordResetDto) {
    const user = await this.userRepository.findOne({
      where: { email: data.email.trim().toLowerCase() },
    });

    if (!user) {
      throw new BadRequestException('Email not found in our system');
    }

    const challenge = await this.passwordResetTokenRepository.findOne({
      where: { userId: user.id },
    });

    if (!challenge) {
      throw new BadRequestException('No password reset request was found');
    }

    if (challenge.expiresAt.getTime() < Date.now()) {
      await this.passwordResetTokenRepository.delete(challenge.id);
      throw new BadRequestException('Verification code has expired');
    }

    if (challenge.used) {
      await this.passwordResetTokenRepository.delete(challenge.id);
      throw new BadRequestException('This reset link has already been used');
    }

    const counted = await this.passwordResetTokenRepository.increment(
      { id: challenge.id, attempts: LessThan(5) },
      'attempts',
      1,
    );
    if (!counted.affected) {
      throw new BadRequestException(
        'Too many incorrect attempts. Please request a new code.',
      );
    }

    const isValid = safeEqual(
      challenge.tokenHash,
      sha256(`${user.id}:${data.code}`),
    );

    if (!isValid) {
      throw new BadRequestException('Invalid verification code');
    }

    const grantToken = randomBytes(32).toString('hex');
    const claimed = await this.passwordResetTokenRepository.update(
      { id: challenge.id, used: false },
      { used: true, grantHash: sha256(grantToken) },
    );
    if (!claimed.affected) {
      throw new BadRequestException('This reset link has already been used');
    }

    return {
      message: 'Code verified successfully',
      grantToken,
    };
  }

  async resetPassword(data: ResetPasswordDto) {
    const user = await this.userRepository.findOne({
      where: { email: data.email.trim().toLowerCase() },
    });

    if (!user) {
      throw new BadRequestException('Email not found in our system');
    }

    const challenge = await this.passwordResetTokenRepository.findOne({
      where: { userId: user.id },
    });

    if (!challenge) {
      throw new BadRequestException('No password reset request was found');
    }

    if (!challenge.used) {
      throw new BadRequestException('You must verify the code first');
    }

    if (challenge.expiresAt.getTime() < Date.now()) {
      await this.passwordResetTokenRepository.delete(challenge.id);
      throw new BadRequestException('Password reset has expired');
    }

    if (
      !challenge.grantHash ||
      !safeEqual(challenge.grantHash, sha256(data.grantToken))
    ) {
      throw new BadRequestException('Invalid or expired reset grant');
    }

    user.passwordHash = await bcrypt.hash(data.newPassword, 12);
    user.sessionVersion = (user.sessionVersion || 0) + 1;
    await this.userRepository.save(user);

    await this.passwordResetTokenRepository.delete(challenge.id);

    try {
      await this.mailService.sendPasswordResetCompleted(user.email);
    } catch {}

    return {
      message: 'Password has been reset successfully',
    };
  }

  async setupTotp(userId: number, currentPassword: string) {
    const user = await this.requireUser(userId, currentPassword);

    await this.totpEnrollmentRepository.delete({ userId });

    const secret = this.totpService.generateSecret();
    const encryptedSecret = this.totpService.encryptSecret(secret);
    const token = randomBytes(32).toString('hex');
    const tokenHash = sha256(token);

    const enrollment = this.totpEnrollmentRepository.create({
      userId,
      secretEncrypted: encryptedSecret,
      tokenHash,
      expiresAt: new Date(Date.now() + TOTP_LOGIN_CHALLENGE_TTL_MS),
      attempts: 0,
    });

    await this.totpEnrollmentRepository.save(enrollment);

    const provisioningUri = this.totpService.generateProvisioningUri(
      user.email,
      secret,
    );

    return {
      token,
      qrCodeUrl: provisioningUri,
      secret: this.totpService.decryptSecret(encryptedSecret),
    };
  }

  async verifyTotpSetup(userId: number, token: string, code: string) {
    const user = await this.requireUser(userId);

    const enrollment = await this.totpEnrollmentRepository.findOne({
      where: { userId },
    });

    if (!enrollment) {
      throw new BadRequestException('No pending TOTP enrollment found');
    }

    if (enrollment.expiresAt.getTime() < Date.now()) {
      await this.totpEnrollmentRepository.delete(enrollment.id);
      throw new BadRequestException('TOTP enrollment has expired');
    }

    if (enrollment.attempts >= TOTP_MAX_ATTEMPTS) {
      await this.totpEnrollmentRepository.delete(enrollment.id);
      throw new BadRequestException('tooManyTOTPAttempts');
    }

    if (!safeEqual(enrollment.tokenHash, sha256(token))) {
      enrollment.attempts += 1;
      await this.totpEnrollmentRepository.save(enrollment);
      throw new BadRequestException('Invalid enrollment token');
    }

    if (!enrollment.secretEncrypted) {
      await this.totpEnrollmentRepository.delete(enrollment.id);
      throw new BadRequestException('No pending TOTP enrollment found');
    }

    const secret = this.totpService.decryptSecret(enrollment.secretEncrypted);

    if (!this.totpService.verifyToken(secret, code)) {
      enrollment.attempts += 1;
      await this.totpEnrollmentRepository.save(enrollment);
      throw new BadRequestException('Invalid TOTP verification code');
    }

    const recoveryCodes =
      this.totpService.generateRecoveryCodes(RECOVERY_CODE_COUNT);
    const codeHashes = recoveryCodes.map((code) => ({
      userId,
      codeHash: sha256(code),
      used: false,
    }));

    await this.totpRecoveryCodeRepository.delete({ userId });
    await this.totpRecoveryCodeRepository.save(codeHashes);

    user.totpEnabled = true;
    user.totpSecretEncrypted = enrollment.secretEncrypted;
    user.totpLastUsedStep = null;

    await this.userRepository.save(user);
    await this.totpEnrollmentRepository.delete(enrollment.id);

    return {
      recoveryCodes,
      message: 'TOTP two-factor authentication enabled successfully',
    };
  }

  private async createTotpLoginChallenge(userId: number) {
    await this.totpLoginChallengeRepository.delete({ userId });

    const token = randomBytes(32).toString('hex');
    const tokenHash = sha256(token);

    const challenge = this.totpLoginChallengeRepository.create({
      userId,
      tokenHash,
      expiresAt: new Date(Date.now() + TOTP_LOGIN_CHALLENGE_TTL_MS),
      attempts: 0,
    });

    await this.totpLoginChallengeRepository.save(challenge);

    return {
      requiresTwoFactor: true,
      challengeToken: token,
      message: 'TOTP verification required',
    };
  }

  async verifyTotpLogin(challengeToken: string, code: string) {
    const tokenHash = sha256(challengeToken);

    const challenge = await this.totpLoginChallengeRepository.findOne({
      where: { tokenHash },
    });

    if (!challenge) {
      throw new UnauthorizedException('Login challenge is invalid');
    }

    if (challenge.expiresAt.getTime() < Date.now()) {
      await this.totpLoginChallengeRepository.delete(challenge.id);
      throw new UnauthorizedException('Login challenge expired');
    }

    const counted = await this.totpLoginChallengeRepository.increment(
      { id: challenge.id, attempts: LessThan(TOTP_MAX_ATTEMPTS) },
      'attempts',
      1,
    );
    if (!counted.affected) {
      await this.totpLoginChallengeRepository.delete(challenge.id);
      throw new UnauthorizedException(
        'Too many incorrect attempts. Please log in again.',
      );
    }

    const user = await this.userRepository.findOne({
      where: { id: challenge.userId },
    });

    if (!user || !user.totpEnabled || !user.totpSecretEncrypted) {
      await this.totpLoginChallengeRepository.delete(challenge.id);
      throw new UnauthorizedException('Login challenge is no longer valid');
    }

    const secret = this.totpService.decryptSecret(user.totpSecretEncrypted);

    // A code works only once: its step must come after the last step used.
    const step = this.totpService.findTokenStep(secret, code);
    const lastUsedStep = Number(user.totpLastUsedStep ?? -1);
    let isValid = step !== null && step > lastUsedStep;

    let recoveryCodeUsed = false;
    if (!isValid && (await this.consumeRecoveryCode(user.id, code))) {
      isValid = true;
      recoveryCodeUsed = true;
    }

    if (!isValid) {
      throw new UnauthorizedException('Invalid verification code');
    }

    if (!recoveryCodeUsed && step !== null) {
      user.totpLastUsedStep = step.toString();
    }

    const claimed = await this.totpLoginChallengeRepository.delete({
      id: challenge.id,
    });
    if (!claimed.affected) {
      throw new UnauthorizedException('Login challenge is invalid');
    }

    await this.userRepository.update(
      { id: user.id },
      { totpLastUsedStep: user.totpLastUsedStep },
    );

    return this.issueAuthenticatedSession(user);
  }

  async disableTotp(userId: number, currentPassword: string, code: string) {
    const user = await this.requireUser(userId, currentPassword);

    const secret = user.totpSecretEncrypted
      ? this.totpService.decryptSecret(user.totpSecretEncrypted)
      : null;

    let isValid = false;

    if (secret && this.totpService.verifyToken(secret, code)) {
      isValid = true;
    }

    if (!isValid && (await this.consumeRecoveryCode(userId, code))) {
      isValid = true;
    }

    if (!isValid) {
      throw new UnauthorizedException('Invalid verification code');
    }

    user.totpEnabled = false;
    user.totpSecretEncrypted = null;
    user.totpLastUsedStep = null;

    await this.totpRecoveryCodeRepository.delete({ userId });
    await this.userRepository.save(user);

    return this.getSecuritySettings(userId);
  }

  async regenerateRecoveryCodes(userId: number, currentPassword: string) {
    const user = await this.requireUser(userId, currentPassword);

    if (!user.totpEnabled) {
      throw new BadRequestException('TOTP is not enabled');
    }

    await this.totpRecoveryCodeRepository.delete({ userId });

    const recoveryCodes =
      this.totpService.generateRecoveryCodes(RECOVERY_CODE_COUNT);
    const codeHashes = recoveryCodes.map((code) => ({
      userId,
      codeHash: sha256(code),
      used: false,
    }));

    await this.totpRecoveryCodeRepository.save(codeHashes);

    return {
      recoveryCodes,
      message: 'Recovery codes regenerated successfully',
    };
  }

  async validateCredentials(data: LoginDto) {
    const user = await this.userRepository.findOne({
      where: { email: data.email.trim().toLowerCase() },
    });
    if (!user) throw new UnauthorizedException('Invalid contact or password');

    const passwordMatches = await bcrypt.compare(
      data.password,
      user.passwordHash,
    );
    if (!passwordMatches)
      throw new UnauthorizedException('invalid contact or password');

    return this.completeLogin(user);
  }

  async getSecuritySettings(userId: number) {
    const user = await this.requireUser(userId);

    return {
      totp2faEnabled: user.totpEnabled,
      googleEmail: user.googleEmail,
      googleLinked: Boolean(user.googleId),
    };
  }
}
