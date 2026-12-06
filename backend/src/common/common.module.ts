import { Global, Module } from '@nestjs/common';
import { StructuredLoggerService } from './logger/structured-logger.service';
import { PrismaService } from './prisma/prisma.service';
import { QueueService } from './queue/queue.service';
import { RedisService } from './redis/redis.service';

@Global()
@Module({
  providers: [StructuredLoggerService, PrismaService, QueueService, RedisService],
  exports: [StructuredLoggerService, PrismaService, QueueService, RedisService],
})
export class CommonModule {}
