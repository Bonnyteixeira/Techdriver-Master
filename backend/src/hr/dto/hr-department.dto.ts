import { IsString, IsOptional, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateHrDepartmentDto {
  @ApiProperty() @IsString() @MaxLength(160) nome: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() gestorResponsavelId?: string | null;
}

export class UpdateHrDepartmentDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() gestorResponsavelId?: string | null;
}
