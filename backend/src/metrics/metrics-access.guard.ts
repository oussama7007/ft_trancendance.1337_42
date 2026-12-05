import { ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { safeEqual, sha256 } from '../auth/hash.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

// /metrics is for signed-in users. Prometheus cannot sign in,
// so it sends the METRICS_TOKEN from .env as a Bearer token instead.
@Injectable()
export class MetricsAccessGuard extends JwtAuthGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    if (isPrometheus(request.headers.authorization)) {
      return true;
    }

    return super.canActivate(context);
  }
}

function isPrometheus(authorization: string | undefined): boolean {
  const expected = process.env.METRICS_TOKEN;
  const [type, token] = authorization?.split(' ') ?? [];

  if (!expected || type !== 'Bearer' || !token) {
    return false;
  }

  return safeEqual(sha256(token), sha256(expected));
}
