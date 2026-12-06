import { Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { App, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';

export interface DecodedFirebaseIdentity {
  uid: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
}

@Injectable()
export class FirebaseAdminService implements OnModuleInit {
  private app: App | null = null;

  constructor(private readonly logger: StructuredLoggerService) {}

  onModuleInit(): void {
    const existing = getApps();
    if (existing.length > 0) {
      this.app = existing[0];
      return;
    }

    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKeyRaw = process.env.FIREBASE_PRIVATE_KEY;

    if (!projectId || !clientEmail || !privateKeyRaw || privateKeyRaw.includes('...')) {
      this.logger.warn('firebase_admin_skipped_missing_env');
      return;
    }

    try {
      const privateKey = privateKeyRaw.replace(/\\n/g, '\n');
      this.app = initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
      });
      this.logger.log('firebase_admin_initialized', { projectId });
    } catch (error) {
      this.logger.error('firebase_admin_init_failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async verifyIdToken(idToken: string): Promise<DecodedFirebaseIdentity> {
    if (!this.app) {
      throw new UnauthorizedException({
        code: 'AUTH_NOT_CONFIGURED',
        message: 'Authentication service is not configured.',
      });
    }

    try {
      const decoded = await getAuth(this.app).verifyIdToken(idToken, true);
      if (!decoded.email) {
        throw new UnauthorizedException({
          code: 'EMAIL_REQUIRED',
          message: 'Your sign-in account must include an email address.',
        });
      }
      return {
        uid: decoded.uid,
        email: decoded.email.toLowerCase(),
        displayName:
          typeof decoded.name === 'string' && decoded.name.trim().length > 0
            ? decoded.name.trim()
            : decoded.email.split('@')[0],
        avatarUrl: typeof decoded.picture === 'string' ? decoded.picture : null,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.warn('firebase_token_invalid', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: 'Your session expired or is invalid. Please sign in again.',
      });
    }
  }
}
