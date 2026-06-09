import { IsString, IsUUID, IsNumber, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ValidarCupomDto {
  @ApiProperty() @IsString()
  codigo: string;

  @ApiProperty() @IsUUID()
  passageiroId: string;

  @ApiPropertyOptional() @IsOptional() @IsNumber()
  valorCorrida?: number;
}
