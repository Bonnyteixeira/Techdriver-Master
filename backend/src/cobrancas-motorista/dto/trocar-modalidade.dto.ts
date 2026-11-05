import { IsEnum, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MeioMensalidade } from '../../billing-plans/entities/driver-subscription.entity';

// MEN-11 (a) — troca de modalidade pelo próprio motorista. Meio e parcelas só
// valem para planos com mensalidade e são validados contra o plano (MEN-07).
export class TrocarModalidadeDto {
  @ApiProperty() @IsUUID()
  planId: string;

  @ApiPropertyOptional({ enum: MeioMensalidade }) @IsOptional() @IsEnum(MeioMensalidade)
  meio?: MeioMensalidade;

  @ApiPropertyOptional({ minimum: 1, maximum: 12 }) @IsOptional() @IsInt() @Min(1) @Max(12)
  parcelas?: number;
}
