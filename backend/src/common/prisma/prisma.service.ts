import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { StructuredLoggerService } from '../logger/structured-logger.service';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private connected = false;

  constructor(private readonly logger: StructuredLoggerService) {
    super();
  }

  async onModuleInit(): Promise<void> {
    if (!process.env.DATABASE_URL) {
      this.logger.warn('prisma_skipped_no_database_url');
      return;
    }
    try {
      await this.$connect();
      this.connected = true;
      this.logger.log('prisma_connected');
    } catch (error) {
      this.logger.warn('prisma_connect_failed_at_boot', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.connected) {
      await this.$disconnect();
    }
  }

  async checkHealth(): Promise<'connected' | 'error'> {
    if (!process.env.DATABASE_URL) {
      return 'error';
    }
    try {
      await this.$queryRaw`SELECT 1`;
      return 'connected';
    } catch {
      return 'error';
    }
  }
}
