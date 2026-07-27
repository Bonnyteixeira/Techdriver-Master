import { IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LgpdRequestType } from '../entities/lgpd-request.entity';

export class CreateLgpdRequestDto {
  @ApiProperty({ description: 'Usuário titular dos dados (data subject)' })
  @IsUUID()
  userId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  tenantId?: string;

  @ApiProperty({ enum: LgpdRequestType })
  @IsEnum(LgpdRequestType)
  requestType: LgpdRequestType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}
