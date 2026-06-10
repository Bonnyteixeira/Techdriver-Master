import { IsString, IsEnum, IsOptional, IsNumber, IsBoolean, Min } from 'class-validator';

export class AssessRiskDto {
  @IsString()
  entityId: string;

  @IsEnum(['user', 'payment', 'corrida', 'motorista'])
  entityType: 'user' | 'payment' | 'corrida' | 'motorista';

  @IsOptional() @IsNumber() @Min(0)
  requestsInLastMinute?: number;

  @IsOptional() @IsNumber() @Min(0)
  accountAgeDays?: number;

  @IsOptional() @IsNumber() @Min(0)
  amountBrl?: number;

  @IsOptional() @IsBoolean()
  isFirstTransaction?: boolean;

  @IsOptional() @IsBoolean()
  duplicateIndicator?: boolean;
}
