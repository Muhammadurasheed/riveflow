import { Injectable } from '@nestjs/common';
import { Redis } from '@upstash/redis';
import { StructuredLoggerService } from '../logger/structured-logger.service';

@Injectable()
export class RedisService {
  private client: Redis | null = null;

  constructor(private readonly logger: StructuredLoggerService) {
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    if (url && token) {
      this.client = new Redis({ url, token });
    } else {
      this.logger.warn('upstash_redis_skipped_missing_env');
    }
  }

  getClient(): Redis | null {
    return this.client;
  }

  async checkHealth(): Promise<'connected' | 'error'> {
    if (!this.client) {
      return 'error';
    }
    try {
      const pong = await this.client.ping();
      return pong === 'PONG' ? 'connected' : 'error';
    } catch {
      return 'error';
    }
  }
}
