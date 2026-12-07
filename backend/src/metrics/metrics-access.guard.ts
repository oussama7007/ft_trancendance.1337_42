import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { safeEqual, sha256 } from '../auth/hash.js';

// Only Prometheus reads /metrics, with the METRICS_TOKEN from .env.
@Injectable()
export class MetricsAccessGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    return isPrometheus(request.headers.authorization);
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
