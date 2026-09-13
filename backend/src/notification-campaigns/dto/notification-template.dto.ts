import { IsString, IsOptional, IsEnum, MaxLength, Matches } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NotificationTemplateCategoria } from '../entities/notification-template.entity';
import { IMAGEM_DATA_URI_REGEX, IMAGEM_MAX_LENGTH, IMAGEM_MENSAGEM_INVALIDA, IsImagemComBytesValidos } from './imagem-notificacao.validator';

export class CreateNotificationTemplateDto {
  @ApiProperty() @IsString() @MaxLength(160) nome: string;
  @ApiProperty({ enum: NotificationTemplateCategoria }) @IsEnum(NotificationTemplateCategoria) categoria: NotificationTemplateCategoria;
  @ApiProperty() @IsString() @MaxLength(65) titulo: string;
  @ApiProperty() @IsString() @MaxLength(240) mensagem: string;
  @ApiPropertyOptional({ description: 'Data URL base64 da imagem' }) @IsOptional() @IsString() @MaxLength(IMAGEM_MAX_LENGTH) @Matches(IMAGEM_DATA_URI_REGEX, { message: IMAGEM_MENSAGEM_INVALIDA }) @IsImagemComBytesValidos() imagem?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() imagemNome?: string | null;
}
