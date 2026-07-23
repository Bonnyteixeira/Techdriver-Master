import { IsString, IsEnum, IsOptional, IsArray, IsNumber, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { DynamicFareStatus, DynamicFareApplication } from '../entities/dynamic-fare-rule.entity';

class DynamicFareTimeRangeDto {
  @ApiProperty() @IsString() id: string;
  @ApiProperty() @IsString() horaInicio: string;
  @ApiProperty() @IsString() horaFim: string;
  @ApiProperty() @IsNumber() percentual: number;
}

export class CreateDynamicFareRuleDto {
  @ApiProperty() @IsString() nome: string;

  @ApiProperty({ required: false })
  @IsOptional() @IsString() descricao?: string;

  @ApiProperty({ required: false, enum: DynamicFareStatus })
  @IsOptional() @IsEnum(DynamicFareStatus) status?: DynamicFareStatus;

  @ApiProperty({ type: [String] })
  @IsArray() dias: string[];

  @ApiProperty({ type: [DynamicFareTimeRangeDto] })
  @IsArray() @ValidateNested({ each: true }) @Type(() => DynamicFareTimeRangeDto)
  horarios: DynamicFareTimeRangeDto[];

  @ApiProperty({ enum: DynamicFareApplication })
  @IsEnum(DynamicFareApplication) aplicacao: DynamicFareApplication;

  @ApiProperty({ type: [String], required: false })
  @IsOptional() @IsArray() categoriasIds?: string[];

  @ApiProperty({ required: false })
  @IsOptional() @IsString() tenantId?: string;
}

export class UpdateDynamicFareRuleDto extends CreateDynamicFareRuleDto {}
