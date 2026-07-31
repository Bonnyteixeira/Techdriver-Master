import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';

export class CreateCentroCustoDto {
  @ApiProperty() @IsNotEmpty() @IsString() nome: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() responsavel?: string;
}

export class UpdateCentroCustoDto extends PartialType(CreateCentroCustoDto) {}
