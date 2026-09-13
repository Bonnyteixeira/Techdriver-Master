import { IsString, IsOptional, IsEnum, IsDateString, IsUrl, ValidateNested, MaxLength, Matches } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NotificationTipoEnvio, NotificationDestinatarioTipo } from '../entities/notification-campaign.entity';
import { CriteriosSegmentacaoDto } from './criterios-segmentacao.dto';
import { IMAGEM_DATA_URI_REGEX, IMAGEM_MAX_LENGTH, IMAGEM_MENSAGEM_INVALIDA, IsImagemComBytesValidos } from './imagem-notificacao.validator';

export class CreateNotificationCampaignDto {
  @ApiProperty() @IsString() @MaxLength(65) titulo: string;
  @ApiProperty() @IsString() @MaxLength(240) mensagem: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(IMAGEM_MAX_LENGTH) @Matches(IMAGEM_DATA_URI_REGEX, { message: IMAGEM_MENSAGEM_INVALIDA }) @IsImagemComBytesValidos() imagem?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() imagemNome?: string | null;
  // AUDITORIA ENTERPRISE (achado real) — sem restrição de esquema, era
  // possível gravar urlDestino='javascript:alert(1)' ou 'data:text/html,...'.
  // Hoje nada no painel renderiza este campo como link (só é lido pelo
  // payload do FCM, para um app mobile que ainda não existe) — mas gravar o
  // dado malicioso agora significa herdá-lo pronto assim que a Central de
  // Notificações for integrada de verdade ao app. Mesma restrição já usada
  // em outros campos de URL do projeto (submit-document.dto.ts, social-link.dto.ts).
  @ApiPropertyOptional() @IsOptional() @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'URL de destino deve começar com http:// ou https://' }) urlDestino?: string | null;

  @ApiProperty({ enum: NotificationTipoEnvio }) @IsEnum(NotificationTipoEnvio) tipoEnvio: NotificationTipoEnvio;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dataAgendada?: string | null;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{2}:\d{2}$/) horaAgendada?: string | null;

  @ApiProperty({ enum: NotificationDestinatarioTipo }) @IsEnum(NotificationDestinatarioTipo) destinatarioTipo: NotificationDestinatarioTipo;
  @ApiPropertyOptional() @IsOptional() @IsString() segmentacaoNome?: string | null;
  @ApiPropertyOptional({ type: CriteriosSegmentacaoDto }) @IsOptional() @ValidateNested() @Type(() => CriteriosSegmentacaoDto) criterios?: CriteriosSegmentacaoDto | null;
}

export class UpdateNotificationCampaignDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(65) titulo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(240) mensagem?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() dataAgendada?: string | null;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{2}:\d{2}$/) horaAgendada?: string | null;
}

export class AudienciaPreviewDto {
  @ApiProperty({ enum: NotificationDestinatarioTipo }) @IsEnum(NotificationDestinatarioTipo) destinatarioTipo: NotificationDestinatarioTipo;
  @ApiPropertyOptional({ type: CriteriosSegmentacaoDto }) @IsOptional() @ValidateNested() @Type(() => CriteriosSegmentacaoDto) criterios?: CriteriosSegmentacaoDto | null;
}
