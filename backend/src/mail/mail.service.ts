import { Injectable, ServiceUnavailableException } from '@nestjs/common';

import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  // Every email goes through here: one place for the Gmail login and the sender.
  private async send(to: string, subject: string, text: string) {
    const user = process.env.MAIL_USER;
    const pass = process.env.MAIL_PASSWORD;

    if (!user || !pass) {
      throw new ServiceUnavailableException('Email service is not configured');
    }

    await nodemailer
      .createTransport({ service: 'gmail', auth: { user, pass } })
      .sendMail({ from: user, to, subject, text });
  }

  sendVerificationCode(email: string, code: string) {
    return this.send(
      email,
      'Verify your iRent email address',
      `Your verification code is ${code}.\n\nThis code expires in 5 minutes.`,
    );
  }

  sendEmailChangeCompleted(oldEmail: string, newEmail: string) {
    const changedAt = new Date().toISOString();

    return this.send(
      oldEmail,
      'Your iRent email address was changed',
      `Your iRent email address was successfully changed.\n\nOld email: ${oldEmail}\nNew email: ${newEmail}\nChanged at: ${changedAt}\n\nIf you did not make this change, contact iRent support immediately to secure your account.`,
    );
  }

  sendEmailChangeCode(email: string, code: string) {
    return this.send(
      email,
      'Verify your new iRent email address',
      `A request was made to use this address for an iRent account.\n\nYour verification code is:\n\n${code}\n\nThis code expires in 5 minutes. If you did not expect this message, you can ignore it and contact iRent support.`,
    );
  }

  sendPasswordResetCode(email: string, code: string) {
    return this.send(
      email,
      'Reset your iRent password',
      `A request was made to reset your iRent account password.\n\nYour verification code is:\n\n${code}\n\nThis code expires in 5 minutes. If you did not request this, you can ignore this message and your password will remain unchanged.\n\nFor security reasons, never share this code with anyone.`,
    );
  }

  sendPasswordResetCompleted(email: string) {
    const changedAt = new Date().toISOString();

    return this.send(
      email,
      'Your iRent password was reset',
      `Your iRent account password was successfully reset.\n\nReset at: ${changedAt}\n\nIf you did not make this change, contact iRent support immediately to secure your account.`,
    );
  }
}
