import { IsString, IsOptional, IsEnum, IsNumber, IsDateString, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { VeiculoCategoria } from '../entities/veiculo.entity';

export class CreateVeiculoDto {
  @ApiProperty()
  @IsString()
  tenantId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  motoristaId?: string;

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

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  vistoriaExpiry?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  seguroExpiry?: string;
}
