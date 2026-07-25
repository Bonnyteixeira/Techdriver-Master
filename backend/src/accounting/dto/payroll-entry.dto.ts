import { IsString, IsOptional, IsUUID, IsEnum, IsNumber, IsDateString, Min, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PayrollEntryStatus } from '../entities/payroll-entry.entity';

export class CreatePayrollEntryDto {
  @ApiProperty() @IsUUID() funcionarioId: string;
  @ApiProperty() @IsString() @MaxLength(10) competencia: string;

  @ApiProperty() @IsNumber() @Min(0) salarioBase: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) descontoInss?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) descontoIrrf?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) outrosDescontos?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) valeTransporte?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) valeRefeicao?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) outrosBeneficios?: number;

  @ApiPropertyOptional({ enum: PayrollEntryStatus }) @IsOptional() @IsEnum(PayrollEntryStatus) status?: PayrollEntryStatus;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dataPagamento?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() observacoes?: string;
}

export class UpdatePayrollEntryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() funcionarioId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) competencia?: string;

  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) salarioBase?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) descontoInss?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) descontoIrrf?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) outrosDescontos?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) valeTransporte?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) valeRefeicao?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) outrosBeneficios?: number;

  @ApiPropertyOptional({ enum: PayrollEntryStatus }) @IsOptional() @IsEnum(PayrollEntryStatus) status?: PayrollEntryStatus;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dataPagamento?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() observacoes?: string;
}
