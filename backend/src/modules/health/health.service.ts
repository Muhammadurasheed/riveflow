import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { QueueService } from '../../common/queue/queue.service';
import { RedisService } from '../../common/redis/redis.service';
import { HealthResponseDto } from './health.dto';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly queue: QueueService,
  ) {}

  async getHealth(): Promise<HealthResponseDto> {
    const [db, redis] = await Promise.all([
      this.prisma.checkHealth(),
      this.redis.checkHealth(),
    ]);
    const queue = this.queue.checkHealth();
    const status = db === 'connected' && redis === 'connected' && queue === 'connected' ? 'ok' : 'degraded';

    return { status, db, redis, queue };
  }
}
