import { IsString, IsOptional, IsBoolean, IsInt, IsEnum, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TicketCategory } from '../entities/support-ticket.entity';

export class CreateComplaintCategoryDto {
  @ApiProperty() @IsString() @MaxLength(80) nome: string;
  @ApiProperty({ enum: TicketCategory }) @IsEnum(TicketCategory) ticketCategory: TicketCategory;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
}

export class UpdateComplaintCategoryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) nome?: string;
  @ApiPropertyOptional({ enum: TicketCategory }) @IsOptional() @IsEnum(TicketCategory) ticketCategory?: TicketCategory;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() ativo?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() ordem?: number;
}
