import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContestacaoMotivo } from '../entities/contestacao-corrida.entity';

export class AbrirContestacaoDto {
  @ApiProperty({ enum: ContestacaoMotivo }) @IsEnum(ContestacaoMotivo) motivo: ContestacaoMotivo;
  @ApiProperty() @IsString() @MinLength(10) @MaxLength(2000) descricao: string;
  // Só uma indicação do passageiro: o teto (valor da corrida) é conferido no service.
  @ApiPropertyOptional() @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) valorContestado?: number;
}

export class DecidirContestacaoDto {
  @ApiProperty() @IsBoolean() procedente: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) valorReembolso?: number;
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(2000) resposta: string;
}
