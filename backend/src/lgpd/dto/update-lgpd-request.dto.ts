import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { LgpdRequestStatus } from '../entities/lgpd-request.entity';

export class UpdateLgpdRequestDto {
  @ApiPropertyOptional({ enum: LgpdRequestStatus })
  @IsOptional()
  @IsEnum(LgpdRequestStatus)
  status?: LgpdRequestStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  responseNotes?: string;
}
