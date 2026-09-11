import { IsDateString, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CategoriaComunicado } from '../entities/comunicado.entity';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

export class CreateComunicadoDto {
  @ApiProperty() @IsNotEmpty() @IsString() titulo: string;
  @ApiProperty({ enum: CategoriaComunicado }) @IsEnum(CategoriaComunicado) categoria: CategoriaComunicado;
  @ApiProperty() @IsNotEmpty() @IsString() descricao: string;
  // Auditoria Central de Comunicação (2026-09) — achado MÉDIO: `imagemUrl`
  // nunca teve validação (diferente de `anexoUrl`, logo abaixo). `imagemNome`
  // não existe neste DTO — passa `fileNameField` vazio pra nunca achar um
  // nome (o bloqueio de extensão fica a cargo de `anexoUrl`/arquivos; aqui o
  // que importa é magic-bytes real de imagem + antivírus).
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsSafeFileBase64({ message: 'Imagem inválida — apenas JPG e PNG são permitidos, até 10MB', fileNameField: '__sem_nome_comunicado_imagem__' })
  imagemUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsSafeFileBase64({ message: 'Anexo inválido — apenas PDF, JPG e PNG são permitidos, até 10MB', fileNameField: 'anexoNome' }) anexoUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() anexoNome?: string;
  @ApiPropertyOptional({ description: 'Padrão: agora' }) @IsOptional() @IsDateString() dataPublicacao?: string;
}
