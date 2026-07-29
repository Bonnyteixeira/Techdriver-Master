import { IsEnum, IsOptional, IsUUID, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContextoNegocio, MetodoPagamento } from '../entities/payment-routing-rule.entity';

export class UpsertRoutingRuleDto {
  @ApiProperty({ enum: ContextoNegocio })
  @IsEnum(ContextoNegocio)
  contexto: ContextoNegocio;

  @ApiProperty({ enum: MetodoPagamento })
  @IsEnum(MetodoPagamento)
  metodoPagamento: MetodoPagamento;

  @ApiPropertyOptional({ description: 'Gateway de maior prioridade — tentado primeiro' })
  @IsOptional()
  @IsUUID()
  gatewayPrioridade1?: string | null;

  @ApiPropertyOptional({ description: 'Backup caso a prioridade 1 falhe' })
  @IsOptional()
  @IsUUID()
  gatewayPrioridade2?: string | null;

  @ApiPropertyOptional({ description: 'Backup caso as prioridades 1 e 2 falhem' })
  @IsOptional()
  @IsUUID()
  gatewayPrioridade3?: string | null;

  @ApiPropertyOptional({ description: 'Backup caso as prioridades 1, 2 e 3 falhem' })
  @IsOptional()
  @IsUUID()
  gatewayPrioridade4?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  ativo?: boolean;
}
