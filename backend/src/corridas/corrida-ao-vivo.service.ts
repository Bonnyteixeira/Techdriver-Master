import { BadRequestException, ForbiddenException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import { Location } from '../tracking/entities/location.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Role } from '../roles/roles.enum';
import { CorridasService, RequestingUser } from './corridas.service';
import { Corrida, CorridaStatus } from './entities/corrida.entity';
import { FonteRota, RotaEstimativaService } from './cotacao/rota-estimativa.service';
import { CHAT_TEXTO_MAX, CorridaChatMensagem, PapelChat } from './entities/corrida-chat-mensagem.entity';
import { EventsGateway } from '../events/events.gateway';
import { SessaoLigacao, VOICE_PROXY_PROVIDER, VoiceProxyProvider } from './voz/voice-proxy.provider';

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

// P0-19 — corrida ainda em busca de motorista só é "ativa" para a retomada se
// for recente: uma SOLICITADA abandonada (pagamento nunca confirmado) não pode
// prender o passageiro na tela de busca ao reabrir o app.
const BUSCA_ATIVA_MS = 30 * 60 * 1000;
// AGUARDANDO_PAGAMENTO (Etapa 2): cartão recusado / Pix pendente antes do despacho —
// o passageiro volta para a busca, que o leva à falha de pagamento.
const STATUS_EM_BUSCA: CorridaStatus[] = [CorridaStatus.SOLICITADA, CorridaStatus.AGUARDANDO_PAGAMENTO, CorridaStatus.BUSCANDO_MOTORISTA];

export interface CorridaAtivaDto {
  corridaId: string;
  status: CorridaStatus;
  papel: 'PASSAGEIRO' | 'MOTORISTA';
}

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
    private readonly rotaEstimativa: RotaEstimativaService,
    @InjectRepository(Location) private readonly locationRepo: Repository<Location>,
    @InjectRepository(Corrida) private readonly corridaRepo: Repository<Corrida>,
    @InjectRepository(Motorista) private readonly motoristaRepo: Repository<Motorista>,
    @InjectRepository(Passageiro) private readonly passageiroRepo: Repository<Passageiro>,
    @InjectRepository(CorridaChatMensagem) private readonly chatRepo: Repository<CorridaChatMensagem>,
    private readonly eventsGateway: EventsGateway,
    @Inject(VOICE_PROXY_PROVIDER) private readonly voiceProxy: VoiceProxyProvider,
  ) {}

  // RN-061 — ligação entre as partes sem expor o telefone real: o servidor
  // busca os dois números e pede ao proxy um número intermediário. Sem
  // provedor (B-04) responde 503 e o app oferece o chat.
  async abrirLigacao(corridaId: string, requester: RequestingUser & { sub?: string }): Promise<SessaoLigacao> {
    if (requester.role !== Role.PASSENGER && requester.role !== Role.DRIVER) {
      throw new ForbiddenException('Só o passageiro e o motorista da corrida ligam um para o outro');
    }
    const corrida = await this.corridasService.assertCorridaVisivelPor(corridaId, requester);
    if (!STATUS_AO_VIVO.includes(corrida.status) || !corrida.motoristaId) {
      throw new BadRequestException('A ligação fica disponível do aceite até o fim da viagem');
    }
    if (!this.voiceProxy.disponivel(corrida.tenantId)) {
      throw new ServiceUnavailableException('Ligação mascarada indisponível nesta cidade — use o chat da corrida.');
    }
    const [motorista, passageiro] = await Promise.all([
      this.motoristaRepo.findOne({ where: { id: corrida.motoristaId, tenantId: corrida.tenantId }, select: { id: true, phone: true } }),
      this.passageiroRepo.findOne({ where: { id: corrida.passageiroId, tenantId: corrida.tenantId }, select: { id: true, phone: true } }),
    ]);
    const souMotorista = requester.role === Role.DRIVER;
    const origem = souMotorista ? motorista?.phone : passageiro?.phone;
    const destino = souMotorista ? passageiro?.phone : motorista?.phone;
    if (!origem || !destino) throw new BadRequestException('Telefone não cadastrado para a ligação — use o chat da corrida.');
    return this.voiceProxy.abrirSessao({ tenantId: corrida.tenantId, corridaId: corrida.id, telefoneOrigem: origem, telefoneDestino: destino });
  }

  // F5-05 — conversa da corrida (passageiro ↔ motorista). Lê quem vê a corrida
  // (as duas partes e o admin do tenant, pela mesma checagem do detalhe).
  async listarChat(corridaId: string, requester: RequestingUser & { sub?: string }): Promise<ChatMensagemDto[]> {
    const corrida = await this.corridasService.assertCorridaVisivelPor(corridaId, requester);
    const msgs = await this.chatRepo.find({
      where: { corridaId: corrida.id, tenantId: corrida.tenantId }, order: { createdAt: 'ASC' }, take: 200,
    });
    return msgs.map(paraDto);
  }

  // Só as duas partes escrevem, e só com a corrida ao vivo (do aceite ao fim
  // da viagem). Papel e autor vêm do JWT, nunca do corpo.
  async enviarChat(corridaId: string, requester: RequestingUser & { sub?: string }, texto: string): Promise<ChatMensagemDto> {
    const papel: PapelChat | null = requester.role === Role.PASSENGER ? 'PASSAGEIRO' : requester.role === Role.DRIVER ? 'MOTORISTA' : null;
    if (!papel || !requester.sub) throw new ForbiddenException('Só o passageiro e o motorista da corrida conversam pelo chat');
    const corrida = await this.corridasService.assertCorridaVisivelPor(corridaId, requester);
    if (!STATUS_AO_VIVO.includes(corrida.status)) throw new BadRequestException('O chat fica disponível do aceite até o fim da viagem');
    const limpo = normalizarTextoChat(texto);
    if (!limpo) throw new BadRequestException('Mensagem vazia');
    const salva = await this.chatRepo.save(this.chatRepo.create({
      tenantId: corrida.tenantId, corridaId: corrida.id, autorPapel: papel, autorUserId: requester.sub, texto: limpo,
    }));
    const dto = paraDto(salva);
    this.eventsGateway.broadcastToRide(corrida.id, 'ride.chat', dto);
    return dto;
  }

  // P0-19 / RN-073 — "tenho uma corrida em curso?" ao abrir o app
  // (ActiveRideResumeGate). Sempre pelo JWT: o passageiro/motorista do token,
  // nunca um id do cliente. Motorista: só corrida atribuída a ele e ao vivo.
  // Passageiro: também a busca por motorista, se recente.
  async minhaCorridaAtiva(requester: RequestingUser & { sub?: string }): Promise<CorridaAtivaDto | null> {
    if (!requester?.sub) throw new ForbiddenException('Sessão inválida');
    if (requester.role === Role.DRIVER) {
      const motorista = await this.motoristaRepo.findOne({ where: { userId: requester.sub }, select: { id: true, tenantId: true } });
      if (!motorista) return null;
      const corrida = await this.corridaRepo.findOne({
        where: { motoristaId: motorista.id, tenantId: motorista.tenantId, status: In(STATUS_AO_VIVO) },
        order: { createdAt: 'DESC' }, select: { id: true, status: true },
      });
      return corrida ? { corridaId: corrida.id, status: corrida.status, papel: 'MOTORISTA' } : null;
    }
    if (requester.role === Role.PASSENGER) {
      const passageiro = await this.passageiroRepo.findOne({ where: { userId: requester.sub }, select: { id: true, tenantId: true } });
      if (!passageiro) return null;
      const corrida = await this.corridaRepo.findOne({
        where: { passageiroId: passageiro.id, tenantId: passageiro.tenantId, status: In([...STATUS_EM_BUSCA, ...STATUS_AO_VIVO]) },
        order: { createdAt: 'DESC' }, select: { id: true, status: true, createdAt: true },
      });
      if (!corrida) return null;
      if (STATUS_EM_BUSCA.includes(corrida.status) && Date.now() - new Date(corrida.createdAt).getTime() > BUSCA_ATIVA_MS) return null;
      return { corridaId: corrida.id, status: corrida.status, papel: 'PASSAGEIRO' };
    }
    return null;
  }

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

  // F5-02 — ETA real: da última posição do motorista até o alvo da fase
  // (embarque antes do embarque; próxima parada ou destino em viagem) pela
  // rota real (RotaEstimativaService → Directions, cache de 2 min). Sem a API
  // de rotas (B-07) cai no fallback declarado, e `fonte` diz qual foi usado.
  async etaDaCorrida(corridaId: string, requester: RequestingUser & { sub?: string }): Promise<EtaCorridaDto | null> {
    const corrida = await this.corridasService.assertCorridaVisivelPor(corridaId, requester);
    const pos = await this.posicaoDoMotorista(corridaId, requester);
    if (!pos) return null;
    const alvo = alvoDoEta(corrida);
    if (!alvo) return null;
    const rota = await this.rotaEstimativa.calcular(corrida.tenantId, [{ lat: pos.lat, lng: pos.lng }, alvo.ponto]);
    return {
      alvo: alvo.tipo, minutos: rota.tempoMin, distanciaKm: rota.distanciaKm, fonte: rota.fonteRota,
      polyline: rota.polyline ?? null, calculadoAt: new Date().toISOString(),
    };
  }
}

export interface ChatMensagemDto {
  id: string;
  corridaId: string;
  autorPapel: PapelChat;
  texto: string;
  createdAt: string;
}

const paraDto = (m: CorridaChatMensagem): ChatMensagemDto => ({
  id: m.id, corridaId: m.corridaId, autorPapel: m.autorPapel, texto: m.texto, createdAt: new Date(m.createdAt).toISOString(),
});

// Texto livre: sem caracteres de controle, espaços colapsados, até 500.
export function normalizarTextoChat(texto: unknown): string {
  if (typeof texto !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return texto.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, CHAT_TEXTO_MAX);
}

export interface EtaCorridaDto {
  alvo: 'EMBARQUE' | 'PARADA' | 'DESTINO';
  minutos: number;
  distanciaKm: number;
  fonte: FonteRota;
  /** F5-08 — rota real codificada (Google) para o mapa do motorista; null no fallback. */
  polyline: string | null;
  calculadoAt: string;
}

const ponto = (lat: unknown, lng: unknown) => {
  if (lat == null || lng == null) return null;
  const la = Number(lat); const ln = Number(lng);
  return Number.isFinite(la) && Number.isFinite(ln) ? { lat: la, lng: ln } : null;
};

// Alvo do ETA conforme a fase da corrida (null = sem ETA: motorista no
// local, ou sem coordenadas).
export function alvoDoEta(c: Pick<Corrida, 'status' | 'origemLat' | 'origemLng' | 'destinoLat' | 'destinoLng' | 'paradas'>):
  { tipo: EtaCorridaDto['alvo']; ponto: { lat: number; lng: number } } | null {
  if (c.status === CorridaStatus.MOTORISTA_ACEITO || c.status === CorridaStatus.MOTORISTA_A_CAMINHO) {
    const p = ponto(c.origemLat, c.origemLng);
    return p ? { tipo: 'EMBARQUE', ponto: p } : null;
  }
  if (c.status === CorridaStatus.EM_ANDAMENTO) {
    const parada = (c.paradas ?? []).find((x) => !x.concluidaAt);
    const pp = parada ? ponto(parada.lat, parada.lng) : null;
    if (pp) return { tipo: 'PARADA', ponto: pp };
    const d = ponto(c.destinoLat, c.destinoLng);
    return d ? { tipo: 'DESTINO', ponto: d } : null;
  }
  return null;
}
