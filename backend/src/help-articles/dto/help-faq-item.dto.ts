import { IsString, IsOptional, IsInt, IsEnum, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { HelpFaqStatus } from '../entities/help-faq-item.entity';

export class CreateHelpFaqItemDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoriaId?: string | null;
  @ApiProperty() @IsString() @MaxLength(300) pergunta: string;
  @ApiProperty() @IsString() resposta: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
}

export class UpdateHelpFaqItemDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoriaId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) pergunta?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() resposta?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
  @ApiPropertyOptional({ enum: HelpFaqStatus }) @IsOptional() @IsEnum(HelpFaqStatus) status?: HelpFaqStatus;
}
