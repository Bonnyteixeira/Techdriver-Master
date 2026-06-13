import { IsString, IsBoolean, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class AddTicketMessageDto {
  @ApiProperty()
  @IsString()
  content: string;

  @ApiProperty({ required: false, default: false, description: 'Mensagem interna (só visível para suporte)' })
  @IsOptional()
  @IsBoolean()
  isInternal?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  attachmentUrl?: string;
}
