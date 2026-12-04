import { BadRequestException, Injectable } from '@nestjs/common';
import type { PipeTransform } from '@nestjs/common';
import { MAX_DB_ID } from './chat.constants.js';

/** A whole number from 1 to MAX_DB_ID: the only values an id column can hold. */
export function isDbId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_DB_ID;
}

/**
 * Reads an id from the URL or the body. An id the database can't hold (above 2147483647) made Postgres fail
 * with "out of range" and the route answer 500; it gets the same 400 as any other wrong id now.
 * URL ids arrive as numbers (the global ValidationPipe converts them); body ids can be a number or digits.
 */
@Injectable()
export class ParseIdPipe implements PipeTransform<unknown, number> {
  transform(value: unknown): number {
    const id = typeof value === 'string' && /^\d{1,10}$/.test(value) ? Number(value) : value;
    if (!isDbId(id)) throw new BadRequestException('Invalid id');
    return id;
  }
}
