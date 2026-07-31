import { IsString, IsEnum, IsOptional, IsNumber, IsBoolean, IsDateString, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ContractStatus } from '../entities/contract.entity';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

export class CreateContractDto {
  @ApiProperty({ example: 'Contrato de Franquia', description: 'Texto livre — ver CONTRACT_TYPES_SUGERIDOS para a lista usada pelo frontend' })
  @IsString()
  contractType: string;

  @ApiProperty({ example: 'Franquia Catanduva SP', description: 'Contratado (a outra parte do contrato)' })
  @IsString()
  contratadoNome: string;

  @ApiProperty({ required: false, description: 'Contratante — quando omitido, assume-se a Matriz' })
  @IsOptional()
  @IsString()
  contratanteNome?: string;

  @ApiProperty({ required: false, example: '12.345.678/0001-90' })
  @IsOptional()
  @IsString()
  cpfCnpj?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  telefone?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiProperty({ example: 'Contrato de Franquia — Catanduva/SP' })
  @IsString()
  title: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  numeroContrato?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  categoria?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  responsavel?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  periodicidade?: string;

  @ApiProperty({ required: false, example: 'Matriz' })
  @IsOptional()
  @IsString()
  vinculacao?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  vinculoNome?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  renovacaoAutomatica?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  fileUrl?: string;

  @ApiProperty({ required: false, description: 'Arquivo do contrato em base64 (mesmo padrão de upload usado no restante do módulo Jurídico)' })
  @IsOptional()
  @IsString()
  @IsSafeFileBase64({ message: 'Documento inválido — apenas PDF, JPG e PNG são permitidos, até 10MB' })
  arquivoBase64?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  arquivoNome?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiProperty({ required: false, description: 'Valor contratual (R$)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  contractValue?: number;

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
