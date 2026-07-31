import { IsBoolean, IsDateString, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  TipoLancamentoControladoria,
  StatusDespesaControladoria,
  FormaPagamentoDespesaControladoria,
  PeriodicidadeDespesaControladoria,
} from '../entities/controladoria-lancamento.entity';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

export class CreateLancamentoControladoriaDto {
  @ApiProperty({ enum: TipoLancamentoControladoria }) @IsEnum(TipoLancamentoControladoria) tipo: TipoLancamentoControladoria;
  @ApiProperty() @IsNotEmpty() @IsString() descricao: string;
  @ApiProperty() @IsNotEmpty() @IsString() categoria: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() centroCustoId?: string;
  @ApiProperty() @IsNumber() @Min(0) valor: number;
  @ApiProperty() @IsDateString() data: string;
  @ApiPropertyOptional() @IsOptional() @IsString() observacao?: string;

  // ─── Só para tipo=DESPESA ───
  @ApiPropertyOptional() @IsOptional() @IsString() fornecedor?: string;
  @ApiPropertyOptional({ enum: FormaPagamentoDespesaControladoria }) @IsOptional() @IsEnum(FormaPagamentoDespesaControladoria) formaPagamento?: FormaPagamentoDespesaControladoria;
  @ApiPropertyOptional() @IsOptional() @IsString() documentoFiscal?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() competencia?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() vencimento?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dataPagamento?: string;
  @ApiPropertyOptional({ enum: StatusDespesaControladoria }) @IsOptional() @IsEnum(StatusDespesaControladoria) status?: StatusDespesaControladoria;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsSafeFileBase64({ message: 'Anexo inválido — apenas PDF, JPG e PNG são permitidos, até 10MB' }) anexoBase64?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() anexoNome?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() recorrente?: boolean;
  @ApiPropertyOptional({ enum: PeriodicidadeDespesaControladoria }) @IsOptional() @IsEnum(PeriodicidadeDespesaControladoria) periodicidade?: PeriodicidadeDespesaControladoria;
}

export class UpdateLancamentoControladoriaDto extends PartialType(CreateLancamentoControladoriaDto) {}
