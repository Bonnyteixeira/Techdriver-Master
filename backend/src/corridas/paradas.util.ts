import { BadRequestException } from '@nestjs/common';
import { MAX_PARADAS_CORRIDA } from './dto/create-corrida.dto';

// P0-14 — teto de paradas checado também no serviço: create()/estimarCorrida()
// são chamados por dentro (Central de Atendimento, agendadas) sem passar pelo
// ValidationPipe do DTO HTTP.
export function assertParadasDentroDoLimite(paradas: unknown[] | null | undefined): void {
  if ((paradas?.length ?? 0) > MAX_PARADAS_CORRIDA) {
    throw new BadRequestException(`No máximo ${MAX_PARADAS_CORRIDA} paradas por corrida.`);
  }
}
