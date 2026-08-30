import { IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RejectWithdrawalDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  motivo: string;

  // TD-A08: rejeitar devolve dinheiro ao saldo disponível — exige MFA step-up.
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mfaCode?: string;
}
