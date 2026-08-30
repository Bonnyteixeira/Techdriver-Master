import { IsString, IsOptional, IsEnum, IsNumber, IsDateString, Min, Max, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { VeiculoCategoria } from '../entities/veiculo.entity';

export class CreateVeiculoDto {
  // Hardening V-01: mantido no shape por compatibilidade, mas IGNORADO pelo
  // service para papéis franquia (tenant vem do JWT); só a Matriz escolhe.
  @ApiProperty()
  @IsOptional()
  @IsString()
  tenantId?: string;

  // Hardening V-01b: `motoristaId` NÃO entra mais no cadastro genérico — a
  // associação passa exclusivamente pelo fluxo dedicado
  // (PATCH /veiculos/:id/vincular/:motoristaId), que valida tenant/existência/
  // aptidão/dupla-atribuição. Antes, um POST com motoristaId de outra franquia
  // criava um vínculo cross-tenant (confirmado ao vivo).

  @ApiProperty()
  @IsString()
  placa: string;

  @ApiProperty()
  @IsString()
  marca: string;

  @ApiProperty()
  @IsString()
  modelo: string;

  @ApiProperty()
  @IsNumber()
  @Min(1990)
  @Max(new Date().getFullYear() + 1)
  ano: number;

  @ApiProperty()
  @IsString()
  cor: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  renavam?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  chassi?: string;

  @ApiProperty({ enum: VeiculoCategoria })
  @IsEnum(VeiculoCategoria)
  categoria: VeiculoCategoria;

  @ApiPropertyOptional({ description: 'ServiceCategory.id — categoria de corrida (dinâmica) do veículo' })
  @IsOptional()
  @IsUUID()
  serviceCategoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  vistoriaExpiry?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  seguroExpiry?: string;
}
