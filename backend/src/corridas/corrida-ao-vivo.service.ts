import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { Location } from '../tracking/entities/location.entity';
import { CorridasService, RequestingUser } from './corridas.service';
import { CorridaStatus } from './entities/corrida.entity';

// ─────────────────────────────────────────────────────────────────────────────
//  Etapa 5 — corrida em andamento, em tempo real.
//
//  Service à parte do CorridasService de propósito: tudo aqui é leitura ou
//  ação "ao lado" do ciclo de vida (acompanhamento, ETA, chat, destino,
//  compartilhamento) e nunca transiciona o status sozinho. A posse da corrida
//  (passageiro dono / motorista atribuído / admin no tenant) é sempre checada
//  pelo mesmo `assertCorridaVisivelPor` do detalhe da corrida.
// ─────────────────────────────────────────────────────────────────────────────

/** Status em que o motorista está a caminho ou com o passageiro. */
export const STATUS_AO_VIVO: CorridaStatus[] = [
  CorridaStatus.MOTORISTA_ACEITO, CorridaStatus.MOTORISTA_A_CAMINHO,
  CorridaStatus.MOTORISTA_CHEGOU, CorridaStatus.EM_ANDAMENTO,
];

// Ping mais velho que isto não é "posição atual" (app fechado/sem sinal): o
// mapa do passageiro mostra "sem sinal" em vez de um carro parado no lugar errado.
const POSICAO_RECENTE_MS = 2 * 60 * 1000;

export interface PosicaoMotoristaDto {
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
  recordedAt: string;
}

@Injectable()
export class CorridaAoVivoService {
  constructor(
    private readonly corridasService: CorridasService,
    @InjectRepository(Location) private readonly locationRepo: Repository<Location>,
  ) {}

  // P0-18 — posição inicial do motorista para o mapa do passageiro (o resto
  // chega por `driver.location`). Só a do motorista DESTA corrida e só
  // enquanto ela está ao vivo — nunca a posição de quem não está te atendendo.
  async posicaoDoMotorista(corridaId: string, requester: RequestingUser & { sub?: string }): Promise<PosicaoMotoristaDto | null> {
    const corrida = await this.corridasService.assertCorridaVisivelPor(corridaId, requester);
    if (!corrida.motoristaId || !STATUS_AO_VIVO.includes(corrida.status)) return null;
    const ultima = await this.locationRepo.findOne({
      where: { driverId: corrida.motoristaId, tenantId: corrida.tenantId, recordedAt: MoreThanOrEqual(new Date(Date.now() - POSICAO_RECENTE_MS)) },
      order: { recordedAt: 'DESC' },
    });
    if (!ultima) return null;
    return {
      lat: ultima.latitude, lng: ultima.longitude, heading: ultima.heading ?? null, speed: ultima.speed ?? null,
      recordedAt: new Date(ultima.recordedAt).toISOString(),
    };
  }
}
