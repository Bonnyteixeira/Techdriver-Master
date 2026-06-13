import { IsString, IsEnum, IsOptional, IsNumber, IsDateString, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ContractType, ContractStatus } from '../entities/contract.entity';

export class CreateContractDto {
  @ApiProperty({ enum: ContractType })
  @IsEnum(ContractType)
  contractType: ContractType;

  @ApiProperty({ example: 'Franquia Catanduva SP' })
  @IsString()
  partyName: string;

  @ApiProperty({ required: false, example: '12.345.678/0001-90' })
  @IsOptional()
  @IsString()
  partyDocument?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  partyEmail?: string;

  @ApiProperty({ example: 'Contrato de Franquia — Catanduva/SP' })
  @IsString()
  title: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  fileUrl?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiProperty({ required: false, description: 'Valor mensal do contrato (R$)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyValue?: number;

  @ApiProperty({ required: false, description: 'Percentual de royalty (%)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  royaltyPercent?: number;

  @ApiProperty({ required: false, enum: ContractStatus })
  @IsOptional()
  @IsEnum(ContractStatus)
  status?: ContractStatus;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  tenantId?: string;
}
