import { IsString, IsEnum, IsOptional, IsUUID, IsArray, MinLength, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ConversationType } from '../entities/conversation.entity';
import { MessageType } from '../entities/message.entity';

export class CreateDirectConversationDto {
  @ApiProperty() @IsUUID() targetUserId: string;
}

export class CreateGroupDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiProperty({ type: [String] }) @IsArray() @IsUUID(undefined, { each: true }) memberIds: string[];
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
  @ApiPropertyOptional() @IsOptional() @IsString() avatarUrl?: string;
}
