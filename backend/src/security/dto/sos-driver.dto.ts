import { IsString, IsOptional, IsNumber, IsEnum, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OccurrenceType } from '../entities/security-occurrence.entity';

export class TriggerPanicDto {
  @ApiProperty() @IsNumber() lat: number;
  @ApiProperty() @IsNumber() lng: number;
  @ApiPropertyOptional() @IsOptional() @IsString() observacoes?: string;
}

export class UpdatePanicLocationDto {
  @ApiProperty() @IsNumber() lat: number;
  @ApiProperty() @IsNumber() lng: number;
}

export class CreateOccurrenceSelfDto {
  @ApiProperty({ enum: OccurrenceType }) @IsEnum(OccurrenceType) tipo: OccurrenceType;
  @ApiProperty() @IsString() descricao: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() lat?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() lng?: number;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() fotos?: string[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() audios?: string[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() videos?: string[];
}

export class EmergencyContactDto {
  @ApiProperty() @IsString() @MaxLength(80) nome: string;
  @ApiProperty() @IsString() @MaxLength(40) parentesco: string;
  @ApiProperty() @IsString() @MaxLength(20) telefone: string;
}

export class UpdateEmergencyContactDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) parentesco?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) telefone?: string;
}
