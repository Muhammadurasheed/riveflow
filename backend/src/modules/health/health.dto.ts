import { ApiProperty } from '@nestjs/swagger';

export type DependencyState = 'connected' | 'error';
export type OverallHealthStatus = 'ok' | 'degraded';

export class HealthResponseDto {
  @ApiProperty({ enum: ['ok', 'degraded'], example: 'ok' })
  status!: OverallHealthStatus;

  @ApiProperty({ enum: ['connected', 'error'], example: 'connected' })
  db!: DependencyState;

  @ApiProperty({ enum: ['connected', 'error'], example: 'connected' })
  redis!: DependencyState;

  @ApiProperty({ enum: ['connected', 'error'], example: 'connected' })
  queue!: DependencyState;
}
