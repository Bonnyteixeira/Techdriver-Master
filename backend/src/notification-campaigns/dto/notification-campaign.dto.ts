import { IsString, IsOptional, IsEnum, IsDateString, ValidateNested, MaxLength, Matches } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NotificationTipoEnvio, NotificationDestinatarioTipo } from '../entities/notification-campaign.entity';
import { CriteriosSegmentacaoDto } from './criterios-segmentacao.dto';

export class CreateNotificationCampaignDto {
  @ApiProperty() @IsString() @MaxLength(65) titulo: string;
  @ApiProperty() @IsString() @MaxLength(240) mensagem: string;
  @ApiPropertyOptional() @IsOptional() @IsString() imagem?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() imagemNome?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() urlDestino?: string | null;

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
