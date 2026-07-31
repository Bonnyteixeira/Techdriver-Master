import { IsOptional, IsUUID, IsNumber, IsString, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// `amount` positivo credita, negativo debita — mesmo padrão de sinal usado no
// resto do sistema pra evitar dois DTOs quase idênticos (um pra crédito, um
// pra débito).
export class AdjustBalanceDto {
  @ApiProperty() @IsUUID() walletId: string;
  @ApiProperty() @IsNumber() amount: number;
  @ApiProperty() @IsString() @MinLength(3) motivo: string;
  // P7 (hardening): ajuste manual de saldo é operação financeira crítica (doc/SECURITY.md §19) — exige MFA.
  @ApiPropertyOptional() @IsOptional() @IsString() mfaCode?: string;
}
