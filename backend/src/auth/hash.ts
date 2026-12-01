import { createHash, timingSafeEqual } from 'node:crypto';

// Codes and tokens are never stored as they are: only their SHA-256 hash is.
export const sha256 = (text: string) =>
  createHash('sha256').update(text).digest('hex');

// Compares two hashes in constant time, so the response time leaks nothing.
export const safeEqual = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
