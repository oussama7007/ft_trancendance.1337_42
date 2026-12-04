import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { MAX_DB_ID } from './chat.constants.js';
import { ParseIdPipe, isDbId } from './parse-id.pipe.js';

const pipe = new ParseIdPipe();

describe('ParseIdPipe', () => {
  it('keeps every id the database can hold', () => {
    expect(pipe.transform(1)).toBe(1);
    expect(pipe.transform(MAX_DB_ID)).toBe(2147483647);
    expect(pipe.transform('42')).toBe(42);
    expect(pipe.transform('2147483647')).toBe(2147483647);
  });

  it('refuses ids above 2147483647 with a 400 instead of a database error', () => {
    for (const value of [2147483648, 9999999999, 1e20, Number.MAX_SAFE_INTEGER + 2, '2147483648', '9999999999', '99999999999999999999']) {
      expect(() => pipe.transform(value)).toThrow(BadRequestException);
    }
  });

  it('refuses anything that is not a whole positive number', () => {
    for (const value of [0, -1, 1.5, NaN, Infinity, '', ' 5', '5 ', '-1', '1.5', '1e3', '0x10', 'abc', null, undefined, true, [5], {}]) {
      expect(() => pipe.transform(value)).toThrow(BadRequestException);
    }
  });
});

describe('isDbId', () => {
  it('is true only for numbers from 1 to 2147483647', () => {
    expect(isDbId(1)).toBe(true);
    expect(isDbId(MAX_DB_ID)).toBe(true);
    expect(isDbId(MAX_DB_ID + 1)).toBe(false);
    expect(isDbId(0)).toBe(false);
    expect(isDbId('5')).toBe(false);
    expect(isDbId(2.5)).toBe(false);
  });
});
