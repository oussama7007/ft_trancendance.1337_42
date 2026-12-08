import { Injectable } from '@nestjs/common';
import * as crypto from 'node:crypto';
import { generateSync } from '@otplib/totp';
import { crypto as totpCrypto } from '@otplib/plugin-crypto-node';
import { base32 } from '@otplib/plugin-base32-scure';
import { generateTOTP } from '@otplib/uri';

const ENCRYPTION_ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

const TOTP_INTERVAL = 30;
const TOTP_DIGITS = 6;
const TOTP_ALGORITHM = 'sha1';
const TOTP_WINDOW = 1;

function getEncryptionKey(): Buffer {
  const keyHex = process.env.TOTP_ENCRYPTION_KEY;
  if (!keyHex) {
    throw new Error('TOTP_ENCRYPTION_KEY environment variable is not set');
  }
  const key = Buffer.from(keyHex, 'hex');
  if (key.length !== 32) {
    throw new Error('TOTP_ENCRYPTION_KEY must be 32 bytes (64 hex characters)');
  }
  return key;
}

function encrypt(text: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ENCRYPTION_ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(text, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64');
}

function decrypt(encryptedData: string): string {
  const key = getEncryptionKey();
  const buffer = Buffer.from(encryptedData, 'base64');
  const iv = buffer.subarray(0, IV_LENGTH);
  const tag = buffer.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const encrypted = buffer.subarray(IV_LENGTH + TAG_LENGTH);
  const decipher = crypto.createDecipheriv(ENCRYPTION_ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

function generateBase32Secret(length = 32): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bytes = crypto.randomBytes(length);
  let result = '';
  let buffer = 0;
  let bitsLeft = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bitsLeft += 8;
    while (bitsLeft >= 5) {
      result += chars[(buffer >> (bitsLeft - 5)) & 31];
      bitsLeft -= 5;
    }
  }
  return result;
}

function computeTotp(secret: string, counter: number): string {
  return generateSync({
    secret,
    crypto: totpCrypto,
    base32,
    algorithm: TOTP_ALGORITHM,
    digits: TOTP_DIGITS,
    period: TOTP_INTERVAL,
    epoch: counter * TOTP_INTERVAL,
  });
}

function getCurrentTimeStep(): number {
  return Math.floor(Date.now() / 1000 / TOTP_INTERVAL);
}

@Injectable()
export class TotpService {
  private readonly issuer = 'iRent';

  generateSecret(length = 20): string {
    return generateBase32Secret(length);
  }

  generateProvisioningUri(email: string, secret: string): string {
    return generateTOTP({ issuer: this.issuer, label: email, secret });
  }

  // The time step the code belongs to (previous, current or next), or null if it matches none.
  findTokenStep(secret: string, token: string): number | null {
    try {
      const currentStep = getCurrentTimeStep();
      for (let i = -TOTP_WINDOW; i <= TOTP_WINDOW; i++) {
        const expected = computeTotp(secret, currentStep + i);
        if (expected === token) {
          return currentStep + i;
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  verifyToken(secret: string, token: string): boolean {
    return this.findTokenStep(secret, token) !== null;
  }

  encryptSecret(secret: string): string {
    return encrypt(secret);
  }

  decryptSecret(encrypted: string): string {
    return decrypt(encrypted);
  }

  generateRecoveryCodes(count = 8): string[] {
    const codes: string[] = [];
    for (let i = 0; i < count; i++) {
      codes.push(crypto.randomBytes(16).toString('hex').toUpperCase());
    }
    return codes;
  }
}
