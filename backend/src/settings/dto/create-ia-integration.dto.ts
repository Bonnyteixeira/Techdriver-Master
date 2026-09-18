import { IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateIaIntegrationDto {
  @ApiProperty() @IsString() @MaxLength(100) nome: string;
  @ApiProperty() @IsString() @MaxLength(50) fornecedor: string;
  @ApiProperty() @IsString() @MaxLength(500) apiKey: string;
  @ApiProperty() @IsString() @MaxLength(100) modelo: string;
}
