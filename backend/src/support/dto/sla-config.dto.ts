import { IsBoolean, IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TicketCategory } from '../entities/support-ticket.entity';

export class UpsertSlaConfigDto {
  @ApiProperty({ enum: TicketCategory }) @IsEnum(TicketCategory) categoria: TicketCategory;
  @ApiProperty() @IsInt() @Min(1) @Max(720) tempoRespostaHoras: number;
  @ApiProperty() @IsInt() @Min(1) @Max(720) tempoResolucaoHoras: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() ativo?: boolean;
}
