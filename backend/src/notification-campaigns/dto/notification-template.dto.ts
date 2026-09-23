import { IsString, IsOptional, IsEnum, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NotificationTemplateCategoria } from '../entities/notification-template.entity';
import { IMAGEM_MAX_LENGTH, IsImagemComBytesValidos, IsImagemDataUri } from './imagem-notificacao.validator';

export class CreateNotificationTemplateDto {
  @ApiProperty() @IsString() @MaxLength(160) nome: string;
  @ApiProperty({ enum: NotificationTemplateCategoria }) @IsEnum(NotificationTemplateCategoria) categoria: NotificationTemplateCategoria;
  @ApiProperty() @IsString() @MaxLength(65) titulo: string;
  @ApiProperty() @IsString() @MaxLength(240) mensagem: string;
  @ApiPropertyOptional({ description: 'Data URL base64 da imagem' }) @IsOptional() @IsString() @MaxLength(IMAGEM_MAX_LENGTH) @IsImagemDataUri() @IsImagemComBytesValidos() imagem?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() imagemNome?: string | null;
}
