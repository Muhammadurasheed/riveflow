import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/**
 * Phase 0 fail-closed global guard.
 * Any route without @Public() rejects unauthenticated requests until Phase 2A
 * replaces this check with Firebase ID token verification.
 */
@Injectable()
export class FailClosedAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }
    throw new UnauthorizedException({
      code: 'AUTH_REQUIRED',
      message: 'Authentication is required for this endpoint.',
    });
  }
}
