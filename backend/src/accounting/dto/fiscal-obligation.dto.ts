import { IsString, IsOptional, IsEnum, IsDateString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FiscalObligationStatus } from '../entities/fiscal-obligation.entity';

export class CreateFiscalObligationDto {
  @ApiProperty() @IsString() @MaxLength(80) nome: string;
  @ApiProperty() @IsString() @MaxLength(10) competencia: string;
  @ApiProperty() @IsDateString() vencimento: string;
  @ApiPropertyOptional({ enum: FiscalObligationStatus }) @IsOptional() @IsEnum(FiscalObligationStatus) status?: FiscalObligationStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() responsavel?: string;
}

export class UpdateFiscalObligationDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) competencia?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() vencimento?: string;
  @ApiPropertyOptional({ enum: FiscalObligationStatus }) @IsOptional() @IsEnum(FiscalObligationStatus) status?: FiscalObligationStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() responsavel?: string;
}
