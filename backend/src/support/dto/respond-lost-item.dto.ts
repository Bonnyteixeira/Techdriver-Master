import { IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { LostItemDriverResponse } from '../entities/support-ticket.entity';

// Motorista responde ao protocolo de Objeto Perdido — PENDENTE nunca é um
// valor válido de entrada (é o default até o motorista responder).
export class RespondLostItemDto {
  @ApiProperty({ enum: [LostItemDriverResponse.OBJETO_ENCONTRADO, LostItemDriverResponse.NAO_LOCALIZADO] })
  @IsIn([LostItemDriverResponse.OBJETO_ENCONTRADO, LostItemDriverResponse.NAO_LOCALIZADO])
  resposta: LostItemDriverResponse.OBJETO_ENCONTRADO | LostItemDriverResponse.NAO_LOCALIZADO;
}
