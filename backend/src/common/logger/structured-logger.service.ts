import { Injectable } from '@nestjs/common';

export interface StructuredLogFields {
  requestId?: string;
  flowId?: string;
  reference?: string;
  [key: string]: unknown;
}

@Injectable()
export class StructuredLoggerService {
  log(event: string, fields: StructuredLogFields = {}): void {
    this.write('info', event, fields);
  }

  warn(event: string, fields: StructuredLogFields = {}): void {
    this.write('warn', event, fields);
  }

  error(event: string, fields: StructuredLogFields = {}): void {
    this.write('error', event, fields);
  }

  verbose?(message: unknown, context?: string): void {
    this.write('debug', String(message), { context });
  }

  debug?(message: unknown, context?: string): void {
    this.write('debug', String(message), { context });
  }

  private write(level: string, event: string, fields: StructuredLogFields): void {
    const payload = {
      timestamp: new Date().toISOString(),
      level,
      event,
      ...fields,
    };
    const line = JSON.stringify(payload);
    if (level === 'error') {
      process.stderr.write(`${line}\n`);
      void this.forwardSentry(event, fields);
    } else {
      process.stdout.write(`${line}\n`);
    }
  }

  /**
   * Optional lightweight Sentry store API forwarder when SENTRY_DSN is configured
   * without adding native SDK overhead.
   */
  private async forwardSentry(event: string, fields: StructuredLogFields): Promise<void> {
    const dsn = process.env.SENTRY_DSN?.trim();
    if (!dsn || dsn.startsWith('https://replace')) return;
    try {
      const url = new URL(dsn);
      const projectId = url.pathname.replace(/\//g, '');
      const key = url.username;
      if (!projectId || !key) return;
      const endpoint = `${url.protocol}//${url.host}/api/${projectId}/store/`;
      await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${key}, sentry_client=riveflow-node/1.0`,
        },
        body: JSON.stringify({
          event_id: crypto.randomUUID().replace(/-/g, ''),
          timestamp: new Date().toISOString(),
          platform: 'node',
          level: 'error',
          message: event,
          extra: fields,
        }),
        signal: AbortSignal.timeout(3_000),
      });
    } catch {
      // never fail primary flow if Sentry is unreachable
    }
  }
}
