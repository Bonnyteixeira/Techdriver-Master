import { IsString, IsEnum, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { TicketCategory, TicketPriority, TicketTipo, RelacionadoTipo } from '../entities/support-ticket.entity';

export class CreateTicketDto {
  @ApiProperty({ example: 'Problema no processamento de pagamento' })
  @IsString()
  subject: string;

  @ApiProperty({ example: 'Desde ontem as cobranças via PIX estão falhando...' })
  @IsString()
  description: string;

  @ApiProperty({ enum: TicketCategory, default: TicketCategory.OPERACIONAL })
  @IsOptional()
  @IsEnum(TicketCategory)
  category?: TicketCategory;

  @ApiProperty({ enum: TicketPriority, default: TicketPriority.MEDIA })
  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  tenantId?: string;

  @ApiProperty({ enum: TicketTipo, default: TicketTipo.CHAMADO, required: false })
  @IsOptional()
  @IsEnum(TicketTipo)
  tipo?: TicketTipo;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  subcategoria?: string;

  @ApiProperty({ enum: RelacionadoTipo, required: false })
  @IsOptional()
  @IsEnum(RelacionadoTipo)
  relacionadoTipo?: RelacionadoTipo;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  relacionadoId?: string;

  @ApiProperty({ type: [String], required: false, description: 'Data URIs dos anexos da abertura' })
  @IsOptional()
  anexos?: string[];
}
