import { IsString, IsOptional, IsEnum, IsNumber, Min, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountingDocumentStatus } from '../entities/accounting-document.entity';

export class UploadAccountingDocumentDto {
  @ApiProperty() @IsString() @MaxLength(200) nome: string;
  @ApiProperty() @IsString() categoria: string;
  @ApiProperty({ description: 'Data URL base64 do arquivo' }) @IsString() arquivo: string;
  @ApiProperty() @IsString() tipoArquivo: string;
  @ApiProperty() @IsNumber() @Min(0) tamanhoBytes: number;
  @ApiProperty() @IsString() autor: string;
  @ApiProperty() @IsString() franquiaNome: string;
}

export class UpdateAccountingDocumentStatusDto {
  @ApiPropertyOptional({ enum: AccountingDocumentStatus }) @IsOptional() @IsEnum(AccountingDocumentStatus) status?: AccountingDocumentStatus;
}
