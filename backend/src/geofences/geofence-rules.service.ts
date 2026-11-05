import { ContextoDeRede } from '../common/rls/rls-context';
import { ConflictException, Injectable, Logger, OnModuleInit, OnModuleDestroy, UnprocessableEntityException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import Redis from 'ioredis';
import { Geofence, GeofenceStatus } from './entities/geofence.entity';
import { pontoEmCerca, Ponto, Retangulo, retanguloDasCercas } from '../common/geo/geo.util';
import { MetricsService } from '../observability/metrics.service';

// COMP-F1-03 — folga além da área de atendimento na busca de endereços (destino
// logo depois do limite da cerca, bairro vizinho).
export const MARGEM_BUSCA_ENDERECO_KM = 10;

// ───────────────────────────────────────────────────────────────────────────────
// Gate Cercas Geográficas — Critério 6 (BUG CRÍTICO DE NEGÓCIO).
//
// As 4 regras operacionais da cerca (`permitirEmbarque`, `permitirDesembarque`,
// `permitirInicioCorrida`, `permitirFinalizacaoCorrida`) eram PERSISTIDAS mas
// NUNCA lidas por nenhum fluxo — exatamente o mesmo padrão do achado de Área de
// Risco no Gate Final de Segurança. Numa operação nacional isso é um vetor real:
// um aeroporto/zona de pedestres marcado "sem embarque" não impedia nada.
//
// MODELO (restrição opt-in, retrocompatível):
//   • `permitir* = true` é o DEFAULT e NÃO tem efeito (== não haver cerca).
//   • `permitir* = false` numa cerca ATIVA que casa a categoria da corrida
//     BLOQUEIA a ação para pontos DENTRO dessa cerca.
//   • Toda cerca ATIVA existente hoje tem as 4 flags = true → zero mudança de
//     comportamento até o operador marcar uma restrição de propósito.
//
// PONTOS DE CHECAGEM (no CorridasService):
//   permitirEmbarque            → origem, em create()
//   permitirDesembarque         → destino, em create()
//   permitirInicioCorrida       → origem, em iniciar()  (MOTORISTA_CHEGOU→EM_ANDAMENTO)
//   permitirFinalizacaoCorrida  → destino, em finalizar() (EM_ANDAMENTO→FINALIZADA)
//
// Avaliação AO VIVO em cada ponto (não congelada): a cerca vigente no instante
// da ação é a que vale operacionalmente. Sem coordenada → não checa (não inventa
// bloqueio). Cerca de rede (tenant_id NULL) também conta.
// ───────────────────────────────────────────────────────────────────────────────

export type AcaoCerca =
  | 'permitirEmbarque'
  | 'permitirDesembarque'
  | 'permitirInicioCorrida'
  | 'permitirFinalizacaoCorrida';

const ROTULO: Record<AcaoCerca, string> = {
  permitirEmbarque: 'embarque',
  permitirDesembarque: 'desembarque',
  permitirInicioCorrida: 'início de corrida',
  permitirFinalizacaoCorrida: 'finalização de corrida',
};

// TTL do cache de cercas. Teto de defasagem quando o Redis (invalidação
// cross-réplica, abaixo) está fora — nunca serve stale > este valor.
// Override por env só para o harness de gate (rodar sem cache = determinístico
// quando o teste manipula cercas por SQL direto).
const CACHE_TTL_MS = Number(process.env.GEOFENCE_RULES_CACHE_TTL_MS ?? 15_000);

// Gate Final (Comitê Enterprise) — ETAPA 10 (Cache). O cache era um Map
// puramente in-process: numa topologia com N réplicas do backend (suportada —
// ver queue.module.ts e redis-io.adapter.ts), a réplica que criava/alterava uma
// cerca restritiva invalidava só o PRÓPRIO cache; as outras seguiam servindo a
// regra antiga por até CACHE_TTL_MS (janela de bypass de regra operacional).
// Agora toda mutação publica no canal Redis abaixo e TODAS as réplicas
// invalidam na hora. Redis fora → volta ao teto do TTL (degradação graciosa,
// mesmo padrão de LoginThrottleService / *CacheService). NODE_ENV=test não abre
// conexão. GEOFENCE_CACHE_BUS_DISABLE=1 desliga explicitamente.
const CACHE_BUS_CHANNEL = 'geofence:cache:inval';
// Função (não const) para ser controlável em teste: o padrão da suíte é
// NODE_ENV=test → sem conexão; o spec dedicado do bus reabilita.
function cacheBusDesligado(): boolean {
  return process.env.GEOFENCE_CACHE_BUS_DISABLE === '1' || process.env.NODE_ENV === 'test';
}

@Injectable()
export class GeofenceRulesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('GeofenceRulesService');
  private readonly cache = new Map<string, { at: number; cercas: Geofence[] }>();
  private pub: Redis | null = null;
  private sub: Redis | null = null;

  constructor(
    @InjectRepository(Geofence) private readonly repo: Repository<Geofence>,
    private readonly metrics: MetricsService,
  ) {}

  // RLS Fase C: boot de job de rede — bypass declarado.
  @ContextoDeRede('boot:geofence-rules.service')
  onModuleInit(): void {
    if (cacheBusDesligado()) return;
    try {
      const base = {
        host: process.env.REDIS_HOST || 'localhost',
        port: Number(process.env.REDIS_PORT) || 6379,
        password: process.env.REDIS_PASSWORD || undefined,
        connectTimeout: 3000,
        retryStrategy: (times: number) => Math.min(times * 500, 5000),
      };
      // pub: publish deve falhar rápido se o Redis está fora (sem enfileirar).
      this.pub = new Redis({ ...base, maxRetriesPerRequest: 1, enableOfflineQueue: false });
      // sub: a fila offline é o que queremos — o SUBSCRIBE fica pendente e
      // dispara assim que a conexão fica pronta (inclusive em cada reconexão,
      // via o handler 'ready' abaixo). enableOfflineQueue:false aqui dava
      // "Stream isn't writeable" porque onModuleInit roda antes do socket abrir.
      this.sub = new Redis({ ...base, maxRetriesPerRequest: null });
      this.pub.on('error', (e: Error) => this.debounceRedisWarn(e));
      this.sub.on('error', (e: Error) => this.debounceRedisWarn(e));
      const assinar = () => this.sub?.subscribe(CACHE_BUS_CHANNEL).catch((e) => this.debounceRedisWarn(e as Error));
      this.sub.on('ready', () => { void assinar(); });
      void assinar();
      this.sub.on('message', (channel, message) => {
        if (channel !== CACHE_BUS_CHANNEL) return;
        // '*' = invalidação global (cerca de rede); senão um tenantId.
        this.invalidarLocal(message === '*' ? null : message);
        this.metrics.incGeofenceCacheOp('bus-in');
      });
    } catch (e) {
      this.debounceRedisWarn(e as Error);
      this.pub = null;
      this.sub = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    try { await this.pub?.quit(); } catch { /* já caiu */ }
    try { await this.sub?.quit(); } catch { /* já caiu */ }
  }

  private redisWarnAt = 0;
  private debounceRedisWarn(e: Error): void {
    const now = Date.now();
    if (now - this.redisWarnAt > 30_000) {
      this.redisWarnAt = now;
      this.logger.warn(`bus de invalidação de cache de cercas sem Redis — defasagem volta ao teto de ${CACHE_TTL_MS}ms. Causa: ${e.message}`);
    }
  }

  /**
   * Cercas ATIVAS do tenant + de rede (tenant_id NULL). Cache curto por tenant
   * (TTL 15s) — o caminho quente é 1 por criação/início/fim de corrida, e as
   * cercas mudam raramente. `select` só das colunas usadas.
   */
  private async carregarCercas(tenantId: string): Promise<Geofence[]> {
    const hit = this.cache.get(tenantId);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
      this.metrics.incGeofenceCacheOp('hit');
      return hit.cercas;
    }
    this.metrics.incGeofenceCacheOp('miss');
    const cols = [
      'g.id', 'g.tenantId', 'g.nome', 'g.tipoCobertura', 'g.tipoDesenho',
      'g.poligono', 'g.circuloCentro', 'g.circuloRaioMetros',
      'g.categoriasTodas', 'g.categoriasIds', 'g.regras',
      'g.categoriaUrbana', 'g.tipoAreaOperacional', 'g.multiplicadorTarifa',
    ];
    // Duas queries indexadas (idx_geofences_tenant_ativa + idx_geofences_rede_ativa)
    // em vez de `tenant_id = X OR IS NULL` — que vira Seq Scan a 100k cercas.
    const [proprias, rede] = await Promise.all([
      this.repo.createQueryBuilder('g').select(cols)
        .where('g.status = :ativa', { ativa: GeofenceStatus.ATIVA })
        .andWhere('g.tenant_id = :tenantId', { tenantId }).getMany(),
      this.repo.createQueryBuilder('g').select(cols)
        .where('g.status = :ativa', { ativa: GeofenceStatus.ATIVA })
        .andWhere('g.tenant_id IS NULL').getMany(),
    ]);
    const cercas = [...proprias, ...rede];
    this.cache.set(tenantId, { at: Date.now(), cercas });
    if (this.cache.size > 5000) this.podarCache();
    return cercas;
  }

  /**
   * Invalidação LOCAL do cache desta réplica. `null` limpa tudo (mutação de
   * cerca de rede — pode afetar qualquer tenant).
   */
  private invalidarLocal(tenantId: string | null): void {
    if (tenantId === null) this.cache.clear();
    else this.cache.delete(tenantId);
  }

  /**
   * Invalida esta réplica E publica no bus Redis para as demais fazerem o
   * mesmo imediatamente. Chamado por GeofencesService a cada CREATE/UPDATE/
   * DELETE/TOGGLE/DUPLICATE.
   */
  invalidar(tenantId: string | null): void {
    this.invalidarLocal(tenantId);
    if (this.pub) {
      this.pub
        .publish(CACHE_BUS_CHANNEL, tenantId ?? '*')
        .then(() => this.metrics.incGeofenceCacheOp('bus-out'))
        .catch((e) => this.debounceRedisWarn(e as Error));
    }
  }

  private podarCache(): void {
    const agora = Date.now();
    for (const [k, v] of this.cache) if (agora - v.at > CACHE_TTL_MS) this.cache.delete(k);
  }

  private categoriaCasada(cerca: Geofence, categoriaId: string | null | undefined): boolean {
    if (cerca.categoriasTodas) return true;
    if (!categoriaId) return false;
    return (cerca.categoriasIds ?? []).includes(categoriaId);
  }

  /**
   * Retorna a 1ª cerca que BLOQUEIA a ação no ponto, ou `null` se liberado.
   * `null` também quando não há ponto (sem checagem).
   */
  async cercaBloqueadora(
    tenantId: string,
    categoriaId: string | null | undefined,
    ponto: Ponto | null | undefined,
    acao: AcaoCerca,
  ): Promise<Geofence | null> {
    if (!ponto || !Number.isFinite(ponto.lat) || !Number.isFinite(ponto.lng)) return null;
    const fim = this.metrics.startGeofenceRuleEval();
    try {
      const cercas = await this.carregarCercas(tenantId);
      this.metrics.observeGeofenceRulesLoaded(cercas.length);
      for (const cerca of cercas) {
        if (cerca.regras?.[acao] !== false) continue; // true/undefined = sem restrição
        if (!this.categoriaCasada(cerca, categoriaId)) continue;
        if (pontoEmCerca(ponto, cerca)) return cerca;
      }
      return null;
    } finally {
      fim();
    }
  }

  /**
   * RN-043 / P0-13 — área de cobertura da franquia. São as cercas ATIVAS do
   * PRÓPRIO tenant (as de rede são da Matriz e não definem onde a unidade
   * atende), de despacho (`categoriaUrbana` nula — Zonas Urbanas/Áreas
   * Operacionais são camadas de análise/preço) e que permitem embarque (uma
   * cerca "sem embarque" é zona de restrição, não de atendimento).
   *   • `NAO_CONFIGURADA` — a franquia não desenhou nenhuma: nada a validar
   *     (tenant legado continua operando; a resposta declara a situação).
   *   • `DENTRO` / `FORA` — o ponto está (ou não) em alguma delas.
   */
  async cobertura(tenantId: string, ponto: Ponto | null | undefined): Promise<'NAO_CONFIGURADA' | 'DENTRO' | 'FORA'> {
    const cercas = (await this.carregarCercas(tenantId)).filter((c) =>
      c.tenantId === tenantId && !c.categoriaUrbana && c.regras?.permitirEmbarque !== false);
    if (cercas.length === 0) return 'NAO_CONFIGURADA';
    if (!ponto || !Number.isFinite(ponto.lat) || !Number.isFinite(ponto.lng)) return 'FORA';
    return cercas.some((c) => pontoEmCerca(ponto, c)) ? 'DENTRO' : 'FORA';
  }

  /**
   * COMP-F1-03 — retângulo da área de atendimento (mesmas cercas de
   * cobertura()) com margem, para restringir a busca de endereços do app.
   * null = área não configurada (ou CIDADE_INTEIRA): a busca segue só com
   * viés pela posição do passageiro.
   */
  async retanguloDaCobertura(tenantId: string, margemKm = MARGEM_BUSCA_ENDERECO_KM): Promise<Retangulo | null> {
    const cercas = (await this.carregarCercas(tenantId)).filter((c) =>
      c.tenantId === tenantId && !c.categoriaUrbana && c.regras?.permitirEmbarque !== false);
    return retanguloDasCercas(cercas, margemKm);
  }

  /** RN-043 — 422 `FORA_DA_AREA_DE_COBERTURA` quando a origem está fora da área da franquia. */
  async assertCobertura(tenantId: string, origem: Ponto | null | undefined): Promise<'NAO_CONFIGURADA' | 'DENTRO'> {
    const r = await this.cobertura(tenantId, origem);
    if (r === 'FORA') {
      throw new UnprocessableEntityException({
        code: 'FORA_DA_AREA_DE_COBERTURA',
        message: 'Ainda não atendemos este local de embarque. Escolha um ponto dentro da área de atendimento.',
      });
    }
    return r;
  }

  /**
   * RN-044 — multiplicador de tarifa da cerca (`Geofence.multiplicadorTarifa`,
   * ex.: 1.5 numa Área Operacional de alta demanda). Antes era gravado pelo
   * painel e nunca lido. Só cercas do PRÓPRIO tenant (preço é decisão do
   * Franqueado — cerca de rede da Matriz não mexe na tarifa), ativas, que casam
   * a categoria e contêm o ponto (a origem). Várias → vale a MAIOR. Nenhuma,
   * valor nulo ou ≤ 0 → 1 (sem efeito).
   */
  async multiplicadorTarifa(
    tenantId: string,
    categoriaId: string | null | undefined,
    ponto: Ponto | null | undefined,
  ): Promise<{ multiplicador: number; cercaId: string | null }> {
    const neutro = { multiplicador: 1, cercaId: null };
    if (!ponto || !Number.isFinite(ponto.lat) || !Number.isFinite(ponto.lng)) return neutro;
    let melhor: { multiplicador: number; cercaId: string | null } | null = null;
    for (const cerca of await this.carregarCercas(tenantId)) {
      const m = Number(cerca.multiplicadorTarifa);
      if (cerca.tenantId !== tenantId || !(m > 0) || m === 1) continue;
      if (!this.categoriaCasada(cerca, categoriaId) || !pontoEmCerca(ponto, cerca)) continue;
      if (!melhor || m > melhor.multiplicador) melhor = { multiplicador: m, cercaId: cerca.id };
    }
    return melhor ?? neutro;
  }

  /** Lança ConflictException se alguma cerca ATIVA bloquear a ação no ponto. */
  async assertPermitido(
    tenantId: string,
    categoriaId: string | null | undefined,
    ponto: Ponto | null | undefined,
    acao: AcaoCerca,
  ): Promise<void> {
    const bloqueio = await this.cercaBloqueadora(tenantId, categoriaId, ponto, acao);
    if (bloqueio) {
      this.metrics.incGeofenceActionBlocked(acao);
      throw new ConflictException(
        `Operação não permitida nesta região: a cerca geográfica "${bloqueio.nome}" não permite ${ROTULO[acao]}.`,
      );
    }
  }
}
