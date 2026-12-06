import { Injectable, LoggerService } from '@nestjs/common';

@Injectable()
export class StructuredLoggerService implements LoggerService {
  log(message: string, context?: unknown): void {
    this.emit('info', message, context);
  }

  error(message: string, context?: unknown, trace?: string): void {
    this.emit('error', message, context, trace);
  }

  warn(message: string, context?: unknown): void {
    this.emit('warn', message, context);
  }

  debug(message: string, context?: unknown): void {
    if (process.env.NODE_ENV !== 'production') {
      this.emit('debug', message, context);
    }
  }

  verbose(message: string, context?: unknown): void {
    if (process.env.NODE_ENV !== 'production') {
      this.emit('verbose', message, context);
    }
  }

  private emit(
    level: 'info' | 'error' | 'warn' | 'debug' | 'verbose',
    event: string,
    context?: unknown,
    trace?: string,
  ): void {
    const payload: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      level,
      event,
    };
    if (typeof context === 'string') {
      payload.context = context;
    } else if (context && typeof context === 'object') {
      Object.assign(payload, context);
    }
    if (trace) {
      payload.trace = trace;
    }
    const line = JSON.stringify(payload);
    if (level === 'error') {
      process.stderr.write(`${line}\n`);
    } else {
      process.stdout.write(`${line}\n`);
    }
  }
}
