import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { CorridaCotacao } from './corrida-cotacao.entity';
import { haversineKm } from '../../common/utils/haversine.util';
import { Passageiro } from '../../passageiros/entities/passageiro.entity';

// ─── RN-041 / P0-12 — cotação com quote_id, validade e preço travado ────────
//
// Fluxo: POST /corridas/estimar calcula o preço no servidor e EMITE uma
// cotação (quoteId + expiraEm). POST /corridas consome a cotação dentro da
// mesma transação que grava a corrida — `consumida_em` só é marcado se a
// corrida for de fato criada (rollback devolve a cotação) — e a cobrança usa o
// `total` travado nela. Regras de recusa (todas no servidor):
//   • não existe / é de outro tenant ............ COTACAO_INVALIDA
//   • é de outro passageiro ...................... COTACAO_INVALIDA (não confirma que existe)
//   • venceu (COTACAO_TTL_SEGUNDOS) .............. COTACAO_EXPIRADA
//   • já foi usada por outra corrida ............. COTACAO_JA_USADA
//   • pontos/categoria/serviços/cupom diferentes . COTACAO_DIVERGENTE
// O Pix é pós-pago (D3): a cotação trava o preço ESTIMADO; o valor final é
// fechado na finalização (Etapa 6).

/** Validade da cotação — RN-041 pede entre 2 e 5 minutos. */
export const COTACAO_TTL_SEGUNDOS = 300;

/** RN-078 — tolerância entre o horário cotado e o horário agendado. */
export const AGENDAMENTO_TOLERANCIA_MS = 60_000;

/** Tolerância de posição entre o ponto cotado e o ponto pedido no create (GPS/arredondamento). */
export const COTACAO_TOLERANCIA_METROS = 50;

export interface EntradaCotacao {
  origemLat?: number; origemLng?: number; destinoLat?: number; destinoLng?: number;
  paradas?: { lat: number; lng: number }[] | null;
  categoriaId?: string | null;
  serviceOptionIds?: string[] | null;
  cupomCodigo?: string | null;
  /** RN-078 — cotação de agendamento (ISO ou Date). Ausente = corrida imediata. */
  agendadoPara?: string | Date | null;
}

export interface ResultadoCotacao {
  distanciaKm: number; tempoMin: number; fonteRota: string;
  tarifaBase: number; taxasAdicionais: number; totalServicos: number; descontoCupom: number; total: number;
  /** P0-10 — dinâmica (% e fixo) vigente na cotação: o fechamento usa a MESMA, nunca a do instante do fim. */
  acrescimoPercentual?: number; acrescimoFixo?: number;
}

const normCupom = (c?: string | null) => (c ? c.trim().toUpperCase() : null);
const normIds = (ids?: string[] | null) => [...new Set((ids ?? []).filter(Boolean))].sort();

// Purga oportunista de cotações vencidas há mais de 1 dia (sem job dedicado):
// a cada N emissões, um DELETE indexado por expira_em.
const PURGA_A_CADA = 500;

@Injectable()
export class CotacaoService {
  private readonly logger = new Logger(CotacaoService.name);
  private emissoes = 0;

  constructor(
    @InjectRepository(CorridaCotacao) private readonly repo: Repository<CorridaCotacao>,
    @InjectRepository(Passageiro) private readonly passageirosRepo: Repository<Passageiro>,
  ) {}

  /** Passageiro do usuário do JWT (a cotação do app fica presa a ele). */
  async passageiroDoUsuario(userId: string | undefined): Promise<Passageiro | null> {
    if (!userId) return null;
    return this.passageirosRepo.findOne({ where: { userId } });
  }

  /**
   * Cotação a usar no create. PASSAGEIRO é obrigado a mandar `quoteId` (o
   * preço que ele viu é o que vale); painel/atendimento e o disparo interno de
   * agendadas podem omitir — aí a cobrança recalcula como antes.
   */
  async resolverParaCriacao(params: {
    quoteId?: string | null; exigida: boolean; tenantId: string; passageiroId: string | null; entrada: EntradaCotacao;
  }): Promise<CorridaCotacao | null> {
    if (!params.quoteId) {
      if (params.exigida) {
        throw new BadRequestException({ message: 'Cotação obrigatória: refaça a estimativa antes de confirmar a corrida.', code: 'COTACAO_OBRIGATORIA' });
      }
      return null;
    }
    return this.validar(params.quoteId, { tenantId: params.tenantId, passageiroId: params.passageiroId, entrada: params.entrada });
  }

  async emitir(params: {
    tenantId: string; passageiroId: string | null; solicitanteUserId: string | null;
    entrada: EntradaCotacao; resultado: ResultadoCotacao;
  }): Promise<{ quoteId: string; expiraEm: Date }> {
    const { entrada, resultado } = params;
    const expiraEm = new Date(Date.now() + COTACAO_TTL_SEGUNDOS * 1000);
    const salva = await this.repo.save(this.repo.create({
      tenantId: params.tenantId,
      passageiroId: params.passageiroId,
      solicitanteUserId: params.solicitanteUserId,
      categoriaId: entrada.categoriaId ?? null,
      origemLat: Number(entrada.origemLat), origemLng: Number(entrada.origemLng),
      destinoLat: Number(entrada.destinoLat), destinoLng: Number(entrada.destinoLng),
      paradas: (entrada.paradas ?? []).map((p) => ({ lat: p.lat, lng: p.lng })),
      serviceOptionIds: normIds(entrada.serviceOptionIds),
      cupomCodigo: normCupom(entrada.cupomCodigo),
      agendadoPara: entrada.agendadoPara ? new Date(entrada.agendadoPara) : null,
      distanciaKm: resultado.distanciaKm,
      tempoMin: resultado.tempoMin,
      fonteRota: resultado.fonteRota,
      tarifaBase: resultado.tarifaBase,
      taxasAdicionais: resultado.taxasAdicionais,
      totalServicos: resultado.totalServicos,
      descontoCupom: resultado.descontoCupom,
      total: resultado.total,
      acrescimoPercentual: resultado.acrescimoPercentual ?? null,
      acrescimoFixo: resultado.acrescimoFixo ?? null,
      expiraEm,
    }));
    if (++this.emissoes % PURGA_A_CADA === 0) void this.purgarVencidas();
    return { quoteId: salva.id, expiraEm };
  }

  /**
   * Confere a cotação contra a corrida pedida, SEM consumir (o consumo é
   * marcado depois, dentro da transação da corrida — ver consumir()).
   * `passageiroId` null = solicitante de painel/atendimento (aceita cotação
   * emitida sem passageiro); passageiro só usa a própria cotação.
   */
  async validar(quoteId: string, ctx: { tenantId: string; passageiroId: string | null; entrada: EntradaCotacao }): Promise<CorridaCotacao> {
    const cotacao = await this.repo.findOne({ where: { id: quoteId, tenantId: ctx.tenantId } });
    const donoOk = cotacao && (cotacao.passageiroId == null || cotacao.passageiroId === ctx.passageiroId);
    if (!cotacao || !donoOk) {
      throw new BadRequestException({ message: 'Cotação inválida para esta corrida. Refaça a estimativa.', code: 'COTACAO_INVALIDA' });
    }
    if (cotacao.consumidaEm) {
      throw new ConflictException({ message: 'Esta cotação já foi usada. Refaça a estimativa.', code: 'COTACAO_JA_USADA' });
    }
    if (new Date(cotacao.expiraEm).getTime() <= Date.now()) {
      throw new BadRequestException({ message: 'A cotação expirou. Confira o novo preço antes de confirmar.', code: 'COTACAO_EXPIRADA' });
    }
    const motivo = divergencia(cotacao, ctx.entrada);
    if (motivo) {
      throw new BadRequestException({ message: `A corrida pedida não corresponde à cotação (${motivo}). Refaça a estimativa.`, code: 'COTACAO_DIVERGENTE' });
    }
    return cotacao;
  }

  /**
   * Marca a cotação como usada pela corrida, na transação `manager` da
   * criação. Atômico: só uma corrida consome cada cotação, e nunca uma vencida
   * (corrida simultânea com a mesma cotação → 409 e rollback da segunda).
   */
  async consumir(manager: EntityManager, cotacaoId: string, corridaId: string): Promise<void> {
    const r = await manager.createQueryBuilder()
      .update(CorridaCotacao)
      .set({ consumidaEm: () => 'now()', corridaId })
      .where('id = :id', { id: cotacaoId })
      .andWhere('consumida_em IS NULL')
      .andWhere('expira_em > now()')
      .execute();
    if (!r.affected) {
      throw new ConflictException({ message: 'Esta cotação já foi usada ou expirou. Refaça a estimativa.', code: 'COTACAO_JA_USADA' });
    }
  }

  /**
   * RN-078 — consome a cotação no AGENDAMENTO (sem corrida ainda), na
   * transação `manager` que grava o agendamento. A corrida disparada depois
   * herda o preço travado (CorridasAgendadasService.dispatch) e é vinculada
   * aqui por vincularCorrida().
   */
  async consumirParaAgendamento(manager: EntityManager, cotacaoId: string): Promise<void> {
    const r = await manager.createQueryBuilder()
      .update(CorridaCotacao)
      .set({ consumidaEm: () => 'now()' })
      .where('id = :id', { id: cotacaoId })
      .andWhere('consumida_em IS NULL')
      .andWhere('expira_em > now()')
      .andWhere('agendado_para IS NOT NULL')
      .execute();
    if (!r.affected) {
      throw new ConflictException({ message: 'Esta cotação já foi usada ou expirou. Refaça a estimativa.', code: 'COTACAO_JA_USADA' });
    }
  }

  /** Liga a cotação de um agendamento à corrida que o scheduler disparou (best-effort). */
  /** P0-10 — cotação que travou o preço da corrida (para o fechamento). */
  async daCorrida(cotacaoId: string | null | undefined, tenantId: string): Promise<CorridaCotacao | null> {
    if (!cotacaoId) return null;
    return this.repo.findOne({ where: { id: cotacaoId, tenantId } });
  }

  async vincularCorrida(cotacaoId: string, corridaId: string): Promise<void> {
    await this.repo.update({ id: cotacaoId }, { corridaId });
  }

  private async purgarVencidas(): Promise<void> {
    try {
      await this.repo.createQueryBuilder().delete().from(CorridaCotacao)
        .where("expira_em < now() - interval '1 day'").andWhere('consumida_em IS NULL').execute();
    } catch (err) {
      this.logger.warn(`Purga de cotações vencidas falhou: ${(err as Error).message}`);
    }
  }
}

/** Primeiro campo em que a corrida pedida difere da cotação, ou null. */
export function divergencia(c: CorridaCotacao, e: EntradaCotacao): string | null {
  // Coordenada ausente/inválida no pedido nunca "bate" com a cotação (NaN > x é false).
  const longe = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
    const d = haversineKm(Number(a.lat), Number(a.lng), Number(b.lat), Number(b.lng)) * 1000;
    return !Number.isFinite(d) || d > COTACAO_TOLERANCIA_METROS;
  };
  if (longe({ lat: c.origemLat, lng: c.origemLng }, { lat: Number(e.origemLat), lng: Number(e.origemLng) })) return 'origem';
  if (longe({ lat: c.destinoLat, lng: c.destinoLng }, { lat: Number(e.destinoLat), lng: Number(e.destinoLng) })) return 'destino';
  const paradas = e.paradas ?? [];
  if ((c.paradas ?? []).length !== paradas.length || c.paradas.some((p, i) => longe(p, paradas[i]))) return 'paradas';
  if ((c.categoriaId ?? null) !== (e.categoriaId ?? null)) return 'categoria';
  if (normIds(c.serviceOptionIds).join(',') !== normIds(e.serviceOptionIds).join(',')) return 'serviços';
  if (normCupom(c.cupomCodigo) !== normCupom(e.cupomCodigo)) return 'cupom';
  // RN-078 — cotação de agendamento só agenda o MESMO horário (tolerância de
  // 1 min), e nunca vira corrida imediata (o preço era de outro horário).
  const agendadaC = c.agendadoPara ? new Date(c.agendadoPara).getTime() : null;
  const agendadaE = e.agendadoPara ? new Date(e.agendadoPara).getTime() : null;
  if ((agendadaC == null) !== (agendadaE == null)) return 'agendamento';
  if (agendadaC != null && agendadaE != null && !(Math.abs(agendadaC - agendadaE) <= AGENDAMENTO_TOLERANCIA_MS)) return 'agendamento';
  return null;
}
