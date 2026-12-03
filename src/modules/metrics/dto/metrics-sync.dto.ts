import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  Max,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';

export class MetricsSyncOperationDto {
  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{8,80}$/)
  operationId!: string;

  @IsIn(['metric', 'period', 'entry'])
  entityType!: 'metric' | 'period' | 'entry';

  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{2,80}$/)
  entityId!: string;

  @IsIn(['upsert', 'delete'])
  action!: 'upsert' | 'delete';

  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  baseRevision!: number;

  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;
}

export class PushMetricsSyncDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => MetricsSyncOperationDto)
  operations!: MetricsSyncOperationDto[];
}
