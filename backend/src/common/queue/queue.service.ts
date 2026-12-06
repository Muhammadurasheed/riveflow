import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import PgBoss from 'pg-boss';
import { StructuredLoggerService } from '../logger/structured-logger.service';

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private boss: PgBoss | null = null;
  private ready = false;

  constructor(private readonly logger: StructuredLoggerService) {}

  async onModuleInit(): Promise<void> {
    const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
    if (!connectionString) {
      this.logger.warn('pgboss_skipped_no_connection_string');
      return;
    }

    try {
      const boss = new PgBoss({
        connectionString,
        ssl: connectionString.includes('supabase.co')
          ? { rejectUnauthorized: false }
          : undefined,
      });

      boss.on('error', (error: Error) => {
        this.logger.error('pgboss_runtime_error', { error: error.message });
      });

      await boss.start();
      this.boss = boss;
      this.ready = true;
      this.logger.log('pgboss_started');
    } catch (error) {
      this.ready = false;
      this.logger.warn('pgboss_init_failed_app_booted_degraded', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.boss && this.ready) {
      await this.boss.stop();
    }
  }

  getClient(): PgBoss | null {
    return this.ready ? this.boss : null;
  }

  checkHealth(): 'connected' | 'error' {
    return this.ready && this.boss !== null ? 'connected' : 'error';
  }
}
