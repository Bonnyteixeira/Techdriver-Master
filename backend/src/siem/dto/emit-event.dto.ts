import { IsEnum, IsOptional, IsString, IsObject } from 'class-validator';
import { SiemAction, SiemSeverity } from '../entities/siem-event.entity';

export class EmitEventDto {
  @IsEnum(SiemAction)
  action: SiemAction;

  @IsOptional() @IsEnum(SiemSeverity)
  severity?: SiemSeverity;

  @IsOptional() @IsString()
  tenantId?: string;

  @IsOptional() @IsString()
  userId?: string;

  @IsOptional() @IsString()
  ip?: string;

  @IsOptional() @IsString()
  userAgent?: string;

  @IsOptional() @IsObject()
  metadata?: Record<string, unknown>;
}
