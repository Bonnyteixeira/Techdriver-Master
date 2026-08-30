import { PartialType } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CreateVeiculoDto } from './create-veiculo.dto';

export class UpdateVeiculoDto extends PartialType(CreateVeiculoDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fotoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  crlvUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vistoriaUrl?: string;

  // Ressalva 2 — categoria de corrida (dinâmica, service_categories) do veículo.
  // Antes só o wizard de autocadastro conseguia gravar isto; o painel não
  // permitia trocar depois. É validada no service (mesmo tenant, não arquivada).
  @ApiPropertyOptional({ description: 'ServiceCategory.id — categoria de corrida do veículo' })
  @IsOptional()
  @IsUUID()
  serviceCategoryId?: string;
}
