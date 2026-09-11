import { IsString, IsEnum, IsOptional, IsUUID, IsArray, IsInt, Min, Max, IsBoolean, MinLength, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MessageType } from '../entities/message.entity';
import { GroupPermissionMode } from '../entities/conversation.entity';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

export class CreateDirectConversationDto {
  @ApiProperty() @IsUUID() targetUserId: string;
}

export class CreateGroupDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiProperty({ type: [String] }) @IsArray() @IsUUID(undefined, { each: true }) memberIds: string[];
  @ApiPropertyOptional({ enum: GroupPermissionMode }) @IsOptional() @IsEnum(GroupPermissionMode) permissionMode?: GroupPermissionMode;
}

export class CreateSupportConversationDto {
  @ApiProperty() @IsString() @MinLength(5) subject: string;
}

export class SendMessageDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(4000) content: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() replyToId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() fileUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() fileName?: string;
  @ApiPropertyOptional({ enum: MessageType }) @IsOptional() @IsEnum(MessageType) type?: MessageType;
}

export class AddMemberDto {
  @ApiProperty() @IsUUID() userId: string;
}

export class UpdateGroupDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsSafeFileBase64({ message: 'Foto do grupo inválida — apenas JPG e PNG são permitidos, até 10MB' })
  avatarUrl?: string;
  @ApiPropertyOptional({ enum: GroupPermissionMode }) @IsOptional() @IsEnum(GroupPermissionMode) permissionMode?: GroupPermissionMode;
}

// ── Configuração do módulo (tenant-scoped) ─────────────────────────────────
export class AtualizarConfiguracaoComunicacaoDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() permitirEntreFranquias?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() permitirAudios?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() permitirImagens?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() permitirArquivos?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() notificacoesTempoReal?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() somNotificacao?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() alertasPrioritarios?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(3650) tempoArmazenamentoDias?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(100000) limiteArquivosPorConversa?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(10) limiteUploadMb?: number;
}

// ── Histórico (busca paginada, cross-conversa) ─────────────────────────────
export class BuscarMensagensQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() usuarioId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() conversaId?: string;
  @ApiPropertyOptional({ enum: MessageType }) @IsOptional() @IsEnum(MessageType) tipo?: MessageType;
  @ApiPropertyOptional({ enum: ['Hoje', '7 Dias', '30 Dias', '90 Dias', 'Todos'] })
  @IsOptional() @IsString() periodo?: 'Hoje' | '7 Dias' | '30 Dias' | '90 Dias' | 'Todos';
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(100) limit?: number;
  @ApiPropertyOptional({ description: 'true = só mensagens IMAGE/FILE (tela Arquivos Compartilhados)' })
  @IsOptional() @IsBoolean() apenasAnexos?: boolean;
}
