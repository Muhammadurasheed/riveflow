import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from '../decorators/auth.decorators';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { StructuredLoggerService } from '../logger/structured-logger.service';
import { FirebaseAdminService } from '../../modules/auth/firebase-admin.service';
import { UsersService } from '../../modules/users/users.service';

@Injectable()
export class FirebaseAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly firebaseAdmin: FirebaseAdminService,
    private readonly usersService: UsersService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = req.header('authorization');

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      this.logger.warn('auth_missing_bearer', {
        requestId: req.requestId,
        path: req.url,
      });
      throw new UnauthorizedException({
        code: 'AUTH_REQUIRED',
        message: 'Sign in to access this resource.',
      });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const decoded = await this.firebaseAdmin.verifyIdToken(token);
    const profile = await this.usersService.upsertFromFirebase(decoded);

    req.user = {
      id: profile.id,
      firebaseUid: decoded.uid,
      email: profile.email,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      phone: profile.phone,
      role: profile.role,
    };

    return true;
  }
}
