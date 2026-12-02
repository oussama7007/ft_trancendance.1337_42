import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Response } from 'express';

// Mistakes we expect from a user. Chrome prints a red console line for every
// 4xx answer, so these are answered with 200 and the real status in the body.
const DEFAULT_CODES: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'INVALID_REQUEST',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.TOO_MANY_REQUESTS]: 'TOO_MANY_REQUESTS',
};

@Catch(HttpException)
export class ExpectedFailureFilter extends BaseExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const status = exception.getStatus();

    // Anything else (404, 503, ...) is a real error and keeps its HTTP status.
    if (!(status in DEFAULT_CODES)) {
      return super.catch(exception, host);
    }

    const body = exception.getResponse();
    const details: {
      code?: unknown;
      message?: unknown;
      retryAfterSeconds?: unknown;
    } = typeof body === 'object' ? body : {};
    // A validation error carries a list of messages: keep the first one.
    const message = Array.isArray(details.message)
      ? details.message[0]
      : details.message;

    host
      .switchToHttp()
      .getResponse<Response>()
      .status(HttpStatus.OK)
      .json({
        ok: false,
        status,
        code:
          typeof details.code === 'string'
            ? details.code
            : DEFAULT_CODES[status],
        message: typeof message === 'string' ? message : exception.message,
        // Only a "please wait" answer has it: how many seconds are left.
        retryAfterSeconds: details.retryAfterSeconds,
      });
  }
}
