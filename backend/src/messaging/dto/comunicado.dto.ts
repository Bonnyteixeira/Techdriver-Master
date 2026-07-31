import { IsDateString, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CategoriaComunicado } from '../entities/comunicado.entity';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

export class CreateComunicadoDto {
  @ApiProperty() @IsNotEmpty() @IsString() titulo: string;
  @ApiProperty({ enum: CategoriaComunicado }) @IsEnum(CategoriaComunicado) categoria: CategoriaComunicado;
  @ApiProperty() @IsNotEmpty() @IsString() descricao: string;
  @ApiPropertyOptional() @IsOptional() @IsString() imagemUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsSafeFileBase64({ message: 'Anexo inválido — apenas PDF, JPG e PNG são permitidos, até 10MB' }) anexoUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() anexoNome?: string;
  @ApiPropertyOptional({ description: 'Padrão: agora' }) @IsOptional() @IsDateString() dataPublicacao?: string;
}
