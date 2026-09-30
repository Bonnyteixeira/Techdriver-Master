import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, MoreThanOrEqual, LessThanOrEqual, Repository } from 'typeorm';
import { ControladoriaCentroCusto } from './entities/controladoria-centro-custo.entity';
import { ControladoriaLancamento, TipoLancamentoControladoria } from './entities/controladoria-lancamento.entity';
import { ControladoriaPeriodo, StatusPeriodoControladoria } from './entities/controladoria-periodo.entity';
import { Setting } from '../settings/entities/setting.entity';
import { IsNull } from 'typeorm';
import { executarComoRede } from '../common/rls/rls-context';
import { CreateCentroCustoDto, UpdateCentroCustoDto } from './dto/centro-custo.dto';
import { CreateLancamentoControladoriaDto, UpdateLancamentoControladoriaDto } from './dto/lancamento.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { assertTenantAccess, scopedTenantId, RequestingUser } from '../billing-plans/billing-plans.service';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { ControladoriaAggregationService } from './controladoria-aggregation.service';

export { RequestingUser };

// P8 (hardening) — módulo Controladoria: antes desta implementação, Centros
// de Custo e os lançamentos manuais de Receitas/Despesas viviam só em
// localStorage (achado do fork financeiro da auditoria) — dado financeiro
// real tratado como preferência de navegador, sem persistência de servidor,
// sem auditoria, perdido ao trocar de dispositivo. "Receitas/Despesas
// Automáticas" (montadas a partir de Payments/Corridas/Assinaturas/Royalties/
// Diárias já reais) não são tocadas aqui — seguem sendo agregadas no
// frontend a partir de dados já reais de outros módulos, o que nunca foi o
// problema.
@Injectable()
export class ControladoriaService {
  constructor(
    @InjectRepository(ControladoriaCentroCusto)
    private readonly centroCustoRepo: Repository<ControladoriaCentroCusto>,
    @InjectRepository(ControladoriaLancamento)
    private readonly lancamentoRepo: Repository<ControladoriaLancamento>,
    @InjectRepository(ControladoriaPeriodo)
    private readonly periodoRepo: Repository<ControladoriaPeriodo>,
    @InjectRepository(Setting)
    private readonly settingRepo: Repository<Setting>,
    private readonly auditLogsService: AuditLogsService,
    private readonly aggregation: ControladoriaAggregationService,
  ) {}

  // ─── Configurações financeiras (bloqueador C3) ──────────────────────────
  // Antes gravadas em localStorage (`techdriver-controladoria-configuracoes`)
  // — verdade financeira num navegador. Agora vivem em `settings` (chaves
  // CONTROLADORIA_*), por tenant, persistidas e auditadas. O motor de DRE já
  // lia `CONTROLADORIA_ALIQUOTA_IMPOSTOS` de `settings`; agora a tela grava lá.
  private static readonly CONFIG_KEYS = {
    aliquotaPadrao: 'CONTROLADORIA_ALIQUOTA_IMPOSTOS',
    regimeTributario: 'CONTROLADORIA_REGIME_TRIBUTARIO',
    competenciaFiscal: 'CONTROLADORIA_COMPETENCIA_FISCAL',
    moeda: 'CONTROLADORIA_MOEDA',
    formatoMonetario: 'CONTROLADORIA_FORMATO_MONETARIO',
    centrosCustoPadrao: 'CONTROLADORIA_CENTROS_CUSTO_PADRAO',
    taxaImplantacaoPadrao: 'CONTROLADORIA_TAXA_IMPLANTACAO',
    taxaSuporteMensal: 'CONTROLADORIA_TAXA_SUPORTE',
    integracaoFinanceiro: 'CONTROLADORIA_INTEGRACAO_FINANCEIRO',
    integracaoPagamentos: 'CONTROLADORIA_INTEGRACAO_PAGAMENTOS',
    integracaoContabilidade: 'CONTROLADORIA_INTEGRACAO_CONTABILIDADE',
  } as const;

  private static readonly REGIMES = ['SIMPLES_NACIONAL', 'LUCRO_PRESUMIDO', 'LUCRO_REAL'];

  async getConfiguracoes(requester: RequestingUser, tenantId?: string): Promise<Record<string, unknown>> {
    const scoped = scopedTenantId(requester, tenantId) ?? null;
    // RLS Fase C: defaults de REDE (tenant_id NULL) são privados à franquia no
    // banco — leitura com elevação declarada; só chaves CONTROLADORIA_* saem daqui.
    const globalRows = (await executarComoRede('controladoria:defaults-da-rede',
      () => this.settingRepo.find({ where: { tenantId: IsNull() } }))).filter((r) => r.key.startsWith('CONTROLADORIA_'));
    const merged: Record<string, string> = Object.fromEntries(globalRows.map((r) => [r.key, r.value]));
    if (scoped) {
      const tenantRows = await this.settingRepo.find({ where: { tenantId: scoped } });
      for (const r of tenantRows) merged[r.key] = r.value;
    }
    const K = ControladoriaService.CONFIG_KEYS;
    const num = (v: string | undefined, def: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : def;
    };
    const bool = (v: string | undefined, def: boolean) => (v === undefined ? def : v === 'true');
    return {
      // Sem alíquota configurada → 0 (o domínio NÃO tem default de 8% — não se
      // inventa tributação; documentado no relatório da auditoria).
      aliquotaPadrao: Math.min(Math.max(num(merged[K.aliquotaPadrao], 0), 0), 100),
      regimeTributario: ControladoriaService.REGIMES.includes(merged[K.regimeTributario]) ? merged[K.regimeTributario] : 'SIMPLES_NACIONAL',
      competenciaFiscal: merged[K.competenciaFiscal] === 'TRIMESTRAL' ? 'TRIMESTRAL' : 'MENSAL',
      moeda: ['BRL', 'USD', 'EUR'].includes(merged[K.moeda]) ? merged[K.moeda] : 'BRL',
      formatoMonetario: merged[K.formatoMonetario] === '1,234.56' ? '1,234.56' : '1.234,56',
      centrosCustoPadrao: merged[K.centrosCustoPadrao] ?? 'Operações, Marketing, Financeiro, Tecnologia',
      taxaImplantacaoPadrao: Math.max(num(merged[K.taxaImplantacaoPadrao], 0), 0),
      taxaSuporteMensal: Math.max(num(merged[K.taxaSuporteMensal], 0), 0),
      integracaoFinanceiro: bool(merged[K.integracaoFinanceiro], true),
      integracaoPagamentos: bool(merged[K.integracaoPagamentos], true),
      integracaoContabilidade: bool(merged[K.integracaoContabilidade], false),
      _escopo: scoped ? 'TENANT' : 'REDE',
    };
  }

  async updateConfiguracoes(requester: RequestingUser, tenantId: string | undefined, dto: Record<string, unknown>): Promise<Record<string, unknown>> {
    const scoped = scopedTenantId(requester, tenantId) ?? null;
    // Escrita de config de REDE (tenant_id NULL) exige papel de Matriz/Financeiro.
    if (scoped === null && !MASTER_ROLES.includes(requester.role) && requester.role !== Role.FINANCIAL_ADMIN) {
      throw new ForbiddenException('Configuração financeira de rede é restrita a papéis de Matriz / Financeiro');
    }
    const K = ControladoriaService.CONFIG_KEYS;
    const anterior = await this.getConfiguracoes(requester, tenantId);
    const updates: Record<string, string> = {};
    const setNum = (campo: keyof typeof K, min: number, max: number) => {
      if (dto[campo] === undefined) return;
      const n = Number(dto[campo]);
      if (!Number.isFinite(n) || n < min || n > max) throw new BadRequestException(`Valor inválido para ${campo}`);
      updates[K[campo]] = String(n);
    };
    setNum('aliquotaPadrao', 0, 100);
    setNum('taxaImplantacaoPadrao', 0, 10_000_000);
    setNum('taxaSuporteMensal', 0, 10_000_000);
    if (dto.regimeTributario !== undefined) {
      if (!ControladoriaService.REGIMES.includes(String(dto.regimeTributario))) throw new BadRequestException('Regime tributário inválido');
      updates[K.regimeTributario] = String(dto.regimeTributario);
    }
    if (dto.competenciaFiscal !== undefined) updates[K.competenciaFiscal] = dto.competenciaFiscal === 'TRIMESTRAL' ? 'TRIMESTRAL' : 'MENSAL';
    if (dto.moeda !== undefined && ['BRL', 'USD', 'EUR'].includes(String(dto.moeda))) updates[K.moeda] = String(dto.moeda);
    if (dto.formatoMonetario !== undefined) updates[K.formatoMonetario] = dto.formatoMonetario === '1,234.56' ? '1,234.56' : '1.234,56';
    if (dto.centrosCustoPadrao !== undefined) updates[K.centrosCustoPadrao] = String(dto.centrosCustoPadrao).slice(0, 500);
    for (const c of ['integracaoFinanceiro', 'integracaoPagamentos', 'integracaoContabilidade'] as const) {
      if (dto[c] !== undefined) updates[K[c]] = String(!!dto[c]);
    }

    for (const [key, value] of Object.entries(updates)) {
      const existing = await this.settingRepo.findOne({ where: { tenantId: scoped === null ? IsNull() : scoped, key } });
      if (existing) await this.settingRepo.update(existing.id, { value });
      else await this.settingRepo.save(this.settingRepo.create({ tenantId: scoped, key, value }));
    }
    void this.auditLogsService.log({
      tenantId: scoped ?? undefined, userId: requester.sub,
      action: 'CONTROLADORIA_CONFIG_ATUALIZADA', resource: 'settings', resourceId: 'controladoria',
      metadata: { escopo: scoped ? 'TENANT' : 'REDE', chaves: Object.keys(updates), anterior: this.subset(anterior, dto), novo: this.subset(dto, dto) },
    });
    return this.getConfiguracoes(requester, tenantId);
  }

  private subset(obj: Record<string, unknown>, keysFrom: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.keys(keysFrom).filter((k) => k in obj).map((k) => [k, obj[k]]));
  }

  // ─── Períodos contábeis / fechamento (bloqueador C10) ────────────────

  private mesAnoDaData(data: string): { ano: number; mes: number } {
    const [ano, mes] = String(data).slice(0, 7).split('-').map(Number);
    return { ano, mes };
  }

  // Trava de escrita: um lançamento com data de referência dentro de um mês
  // FECHADO (para o tenant OU para a rede) não pode ser criado/editado/excluído.
  // GATE 4: aceita um EntityManager de transação — a checagem tem que rodar na
  // mesma transação/conexão que segura o advisory lock, senão volta a haver
  // janela entre "vi ABERTO" e "escrevi".
  private async assertPeriodoAberto(
    tenantId: string,
    dataRef: string | null | undefined,
    manager?: import('typeorm').EntityManager,
  ): Promise<void> {
    if (!dataRef) return;
    const { ano, mes } = this.mesAnoDaData(dataRef);
    const repo = manager ? manager.getRepository(ControladoriaPeriodo) : this.periodoRepo;
    const fechado = await repo
      .createQueryBuilder('p')
      .where('p.ano = :ano AND p.mes = :mes', { ano, mes })
      .andWhere('(p.tenant_id = :tenantId OR p.tenant_id IS NULL)', { tenantId })
      .andWhere('p.status = :st', { st: StatusPeriodoControladoria.FECHADO })
      .getOne();
    if (fechado) {
      throw new ForbiddenException(
        `Período ${String(mes).padStart(2, '0')}/${ano} está FECHADO — lançamentos nesse mês exigem reabertura autorizada. Use um lançamento de ajuste em período aberto.`,
      );
    }
  }

  // GATE 4 — roda `fn` dentro de uma transação, tendo antes adquirido o
  // advisory lock de TODOS os meses relevantes (em ordem canônica, para não
  // deadlockar com um update que toque dois meses). Serializa qualquer escrita
  // de lançamento contra o fechamento do(s) mesmo(s) mês(es).
  private async comMesesTravados<T>(
    tenantId: string,
    datas: (string | null | undefined)[],
    fn: (manager: import('typeorm').EntityManager) => Promise<T>,
  ): Promise<T> {
    const meses = Array.from(
      new Set(
        datas.filter(Boolean).map((d) => {
          const { ano, mes } = this.mesAnoDaData(d as string);
          return `${ano}-${String(mes).padStart(2, '0')}`;
        }),
      ),
    ).sort();
    return this.lancamentoRepo.manager.transaction(async (manager) => {
      for (const ym of meses) {
        const [ano, mes] = ym.split('-').map(Number);
        await this.advisoryLockPeriodo(manager, tenantId, ano, mes);
      }
      return fn(manager);
    });
  }

  async listPeriodos(requester: RequestingUser, tenantId?: string): Promise<ControladoriaPeriodo[]> {
    const scoped = scopedTenantId(requester, tenantId);
    const qb = this.periodoRepo.createQueryBuilder('p').orderBy('p.ano', 'DESC').addOrderBy('p.mes', 'DESC');
    if (scoped) qb.where('(p.tenant_id = :tenantId OR p.tenant_id IS NULL)', { tenantId: scoped });
    return qb.getMany();
  }

  private assertPodeFechar(requester: RequestingUser, tenantId: string | null): void {
    // Franquia pode fechar o próprio mês; papéis de Matriz podem fechar
    // qualquer um (inclusive o período de rede, tenant_id NULL).
    if (MASTER_ROLES.includes(requester.role) || requester.role === Role.FINANCIAL_ADMIN) return;
    if (tenantId === null) throw new ForbiddenException('Só a Matriz fecha o período consolidado da rede');
    if (tenantId !== requester.tenantId) throw new ForbiddenException('Você só pode fechar o período da sua operação');
  }

  // GATE 4 — linearização do fechamento. Toda operação que pode entrar no
  // snapshot de um (tenant, mês) — fechar o período OU criar/editar/excluir um
  // lançamento nesse mês — adquire ESTE advisory lock transacional antes de
  // agir. Resultado: para cada (tenant, mês) existe uma ordem total; um
  // lançamento ou commita ANTES do snapshot (e aparece nele) ou fica bloqueado
  // até o período estar FECHADO (e é rejeitado com 403). Não existe terceiro
  // resultado. `pg_advisory_xact_lock` é liberado automaticamente no fim da
  // transação (inclusive em rollback por crash).
  private async advisoryLockPeriodo(manager: import('typeorm').EntityManager, tenantId: string | null, ano: number, mes: number): Promise<void> {
    const chave = `controladoria:${tenantId ?? 'REDE'}:${ano}:${String(mes).padStart(2, '0')}`;
    await manager.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [chave]);
  }

  async fecharPeriodo(requester: RequestingUser, tenantId: string | null, ano: number, mes: number): Promise<ControladoriaPeriodo> {
    if (!(mes >= 1 && mes <= 12)) throw new BadRequestException('Mês inválido');
    this.assertPodeFechar(requester, tenantId);

    // Garante que a linha do período EXISTE (como ABERTO) antes da transação.
    await this.periodoRepo.manager.query(
      `INSERT INTO controladoria_periodos (id, tenant_id, ano, mes, status, created_at, updated_at)
       VALUES (uuid_generate_v4(), $1, $2, $3, 'ABERTO', now(), now())
       ON CONFLICT (COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid), ano, mes) DO NOTHING`,
      [tenantId, ano, mes],
    );

    return this.periodoRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(ControladoriaPeriodo);

      // 1. Advisory lock — serializa com os lançamentos do mesmo (tenant, mês).
      await this.advisoryLockPeriodo(manager, tenantId, ano, mes);

      // 2. SELECT ... FOR UPDATE da linha do período (consistência da própria linha).
      const existente = await repo
        .createQueryBuilder('p')
        .setLock('pessimistic_write')
        .where('COALESCE(p.tenant_id, :zero) = COALESCE(:tenantId, :zero) AND p.ano = :ano AND p.mes = :mes',
          { zero: '00000000-0000-0000-0000-000000000000', tenantId, ano, mes })
        .getOne();
      if (!existente) throw new BadRequestException('Falha ao preparar o período para fechamento');
      if (existente.status === StatusPeriodoControladoria.FECHADO) {
        return existente; // idempotente: outra requisição concorrente já fechou
      }

      // 3. Snapshot da DRE calculado DENTRO da transação, na conexão da
      //    transação (manager) — enxerga exatamente o estado que será
      //    congelado; nenhum lançamento concorrente pode se intercalar porque
      //    todos disputam o advisory lock acima.
      const regime = 'competencia' as const;
      const snapshot = tenantId
        ? await this.aggregation.dreTenant(tenantId, ano, mes, regime, manager)
        : await this.aggregation.dreMatriz(ano, mes, regime, manager);

      // 4. Congela.
      existente.status = StatusPeriodoControladoria.FECHADO;
      existente.fechadoPor = requester.sub ?? null;
      existente.fechadoEm = new Date();
      existente.snapshotDre = snapshot as any;
      const periodo = await repo.save(existente);

      void this.auditLogsService.log({
        tenantId: tenantId ?? undefined, userId: requester.sub,
        action: 'CONTROLADORIA_PERIODO_FECHADO', resource: 'controladoria_periodos', resourceId: periodo.id,
        metadata: { ano, mes, resultadoOperacional: snapshot.resultadoOperacional, receitaBruta: snapshot.receitaBruta },
      });
      return periodo;
    });
  }

  async reabrirPeriodo(requester: RequestingUser, id: string, motivo: string): Promise<ControladoriaPeriodo> {
    if (!motivo?.trim()) throw new BadRequestException('Motivo da reabertura é obrigatório');
    const periodo = await this.periodoRepo.findOne({ where: { id } });
    if (!periodo) throw new NotFoundException('Período não encontrado');
    // Reabertura é mais restrita: só Matriz / FINANCIAL_ADMIN.
    if (!MASTER_ROLES.includes(requester.role) && requester.role !== Role.FINANCIAL_ADMIN) {
      throw new ForbiddenException('Reabertura de período fechado é restrita a papéis de Matriz / Financeiro');
    }
    if (periodo.status !== StatusPeriodoControladoria.FECHADO) {
      throw new BadRequestException('Período não está fechado');
    }
    periodo.status = StatusPeriodoControladoria.ABERTO;
    periodo.reabertoPor = requester.sub ?? null;
    periodo.reabertoEm = new Date();
    periodo.motivoReabertura = motivo.trim();
    const salvo = await this.periodoRepo.save(periodo);
    void this.auditLogsService.log({
      tenantId: periodo.tenantId ?? undefined, userId: requester.sub,
      action: 'CONTROLADORIA_PERIODO_REABERTO', resource: 'controladoria_periodos', resourceId: id,
      metadata: { ano: periodo.ano, mes: periodo.mes, motivo: motivo.trim() },
    });
    return salvo;
  }

  // ─── Centros de Custo ─────────────────────────────────────────────────

  async listCentrosCusto(requester: RequestingUser, tenantId?: string): Promise<ControladoriaCentroCusto[]> {
    const scoped = scopedTenantId(requester, tenantId);
    return this.centroCustoRepo.find({ where: scoped ? { tenantId: scoped } : {}, order: { createdAt: 'DESC' } });
  }

  async createCentroCusto(tenantId: string, dto: CreateCentroCustoDto, requester: RequestingUser): Promise<ControladoriaCentroCusto> {
    assertTenantAccess(tenantId, requester);
    const criado = await this.centroCustoRepo.save(this.centroCustoRepo.create({ ...dto, tenantId }));
    void this.auditLogsService.log({ tenantId, userId: requester.sub, action: 'CONTROLADORIA_CENTRO_CUSTO_CRIACAO', resource: 'controladoria_centro_custo', resourceId: criado.id });
    return criado;
  }

  async updateCentroCusto(id: string, dto: UpdateCentroCustoDto, requester: RequestingUser): Promise<ControladoriaCentroCusto> {
    const atual = await this.findCentroCusto(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.centroCustoRepo.update(id, dto);
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'CONTROLADORIA_CENTRO_CUSTO_EDICAO', resource: 'controladoria_centro_custo', resourceId: id });
    return this.findCentroCusto(id);
  }

  async removeCentroCusto(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.findCentroCusto(id);
    assertTenantAccess(atual.tenantId, requester);
    // Bloqueador C27: não deixa órfão. Um centro de custo com lançamentos
    // vinculados não pode ser apagado — isso alteraria retroativamente o rateio
    // por centro de meses anteriores.
    const vinculados = await this.lancamentoRepo.count({ where: { centroCustoId: id } });
    if (vinculados > 0) {
      throw new BadRequestException(
        `Centro de custo tem ${vinculados} lançamento(s) vinculado(s) — reclassifique-os antes de excluir.`,
      );
    }
    await this.centroCustoRepo.delete(id);
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'CONTROLADORIA_CENTRO_CUSTO_EXCLUSAO', resource: 'controladoria_centro_custo', resourceId: id });
  }

  private async findCentroCusto(id: string): Promise<ControladoriaCentroCusto> {
    const centro = await this.centroCustoRepo.findOne({ where: { id } });
    if (!centro) throw new NotFoundException('Centro de custo não encontrado');
    return centro;
  }

  // ─── Lançamentos (Receitas Manuais / Despesas) ───────────────────────

  // AUDIT GATE (Controladoria): `competencia`/`vencimento`/`data`/`dataPagamento`
  // são colunas Postgres `date`. O seletor de competência do frontend é um
  // <input type="month"> → envia `YYYY-MM`, que `@IsDateString` deixa passar
  // mas o Postgres rejeita com erro de sintaxe (`'2026-09'::date`) → HTTP 500,
  // despesa nunca salva. Além disso a DRE comparava `competencia === 'YYYY-MM'`
  // e nunca casava contra o `'YYYY-MM-DD'` que o banco devolve. Normaliza
  // qualquer `YYYY-MM` para o 1º dia do mês antes de persistir; datas completas
  // passam intactas; string vazia/nula vira null.
  private static readonly MES_RE = /^\d{4}-\d{2}$/;
  private static readonly DATA_RE = /^\d{4}-\d{2}-\d{2}/;
  private normalizarData(v: unknown, fimDeMes = false): string | null | undefined {
    if (v === undefined) return undefined;
    if (v === null || v === '') return null;
    const s = String(v);
    if (ControladoriaService.MES_RE.test(s)) {
      // AAAA-MM: começo do mês para persistência/`from`; último dia para `to`
      // (senão um filtro `to=2026-09` só pegaria despesas do dia 01).
      if (!fimDeMes) return `${s}-01`;
      const [ano, mes] = s.split('-').map(Number);
      const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate(); // dia 0 do mês seguinte = último do atual
      return `${s}-${String(ultimoDia).padStart(2, '0')}`;
    }
    if (ControladoriaService.DATA_RE.test(s)) return s.slice(0, 10);
    throw new BadRequestException(`Data inválida: "${s}" — use AAAA-MM ou AAAA-MM-DD.`);
  }
  private normalizarDatasDoDto<T extends Record<string, any>>(dto: T): T {
    const out: any = { ...dto };
    for (const campo of ['data', 'competencia', 'vencimento', 'dataPagamento']) {
      if (campo in out) out[campo] = this.normalizarData(out[campo]);
    }
    return out;
  }

  async listLancamentos(
    requester: RequestingUser,
    tenantId?: string,
    tipo?: TipoLancamentoControladoria,
    opts: { from?: string; to?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: ControladoriaLancamento[]; meta: { total: number; page: number; limit: number } }> {
    const scoped = scopedTenantId(requester, tenantId);
    const where: Record<string, unknown> = {};
    if (scoped) where.tenantId = scoped;
    if (tipo) where.tipo = tipo;
    const from = this.normalizarData(opts.from);
    const to = this.normalizarData(opts.to, true);
    if (from && to) where.data = Between(from, to);
    else if (from) where.data = MoreThanOrEqual(from);
    else if (to) where.data = LessThanOrEqual(to);

    // Teto de segurança contra full-scan não paginado (achado AUDIT GATE §37):
    // sem período, uma franquia com anos de despesas puxaria tudo de uma vez.
    const limit = Math.min(Math.max(Number(opts.limit) || 1000, 1), 2000);
    const page = Math.max(Number(opts.page) || 1, 1);
    const [data, total] = await this.lancamentoRepo.findAndCount({
      where,
      order: { data: 'DESC', createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, meta: { total, page, limit } };
  }

  async createLancamento(tenantId: string, dto: CreateLancamentoControladoriaDto, requester: RequestingUser): Promise<ControladoriaLancamento> {
    assertTenantAccess(tenantId, requester);
    const normalizado = this.normalizarDatasDoDto(dto);
    const mesRef = (normalizado as any).competencia ?? normalizado.data;

    return this.comMesesTravados(tenantId, [mesRef], async (manager) => {
      const lancRepo = manager.getRepository(ControladoriaLancamento);
      // Bloqueador C10 + GATE 4: checagem SOB o advisory lock — um fechamento
      // concorrente do mesmo mês ou já commitou (→ 403 aqui) ou está bloqueado
      // atrás deste lock (→ este lançamento entra e aparece no snapshot).
      await this.assertPeriodoAberto(tenantId, mesRef, manager);

      // AUDIT GATE §13: guarda de duplo envio (duplo clique / retry) — <15s.
      const desde = new Date(Date.now() - 15_000);
      const duplicado = await lancRepo
        .createQueryBuilder('l')
        .where('l.tenant_id = :tenantId', { tenantId })
        .andWhere('l.tipo = :tipo', { tipo: normalizado.tipo })
        .andWhere('l.descricao = :descricao', { descricao: normalizado.descricao })
        .andWhere('l.categoria = :categoria', { categoria: normalizado.categoria })
        .andWhere('l.valor = :valor', { valor: normalizado.valor })
        .andWhere('l.data = :data', { data: normalizado.data })
        .andWhere('l.created_at >= :desde', { desde })
        .getOne();
      if (duplicado) return duplicado;

      const criado = await lancRepo.save(lancRepo.create({ ...normalizado, tenantId }));
      void this.auditLogsService.log({
        tenantId, userId: requester.sub,
        action: dto.tipo === TipoLancamentoControladoria.RECEITA ? 'CONTROLADORIA_RECEITA_CRIACAO' : 'CONTROLADORIA_DESPESA_CRIACAO',
        resource: 'controladoria_lancamento', resourceId: criado.id,
        metadata: { valor: normalizado.valor, categoria: normalizado.categoria, data: normalizado.data },
      });
      return criado;
    });
  }

  async updateLancamento(id: string, dto: UpdateLancamentoControladoriaDto, requester: RequestingUser): Promise<ControladoriaLancamento> {
    const atual = await this.findLancamento(id);
    assertTenantAccess(atual.tenantId, requester);
    const normalizado = this.normalizarDatasDoDto(dto);
    const mesOrigem = atual.competencia ?? atual.data;
    const mesDestino = (normalizado as any).competencia ?? normalizado.data ?? atual.data;

    return this.comMesesTravados(atual.tenantId, [mesOrigem, mesDestino], async (manager) => {
      // Bloqueador C10: nem o mês de origem nem o de destino podem estar fechados.
      await this.assertPeriodoAberto(atual.tenantId, mesOrigem, manager);
      await this.assertPeriodoAberto(atual.tenantId, mesDestino, manager);
      const lancRepo = manager.getRepository(ControladoriaLancamento);
      await lancRepo.update(id, normalizado);
      void this.auditLogsService.log({
        tenantId: atual.tenantId, userId: requester.sub,
        action: atual.tipo === TipoLancamentoControladoria.RECEITA ? 'CONTROLADORIA_RECEITA_EDICAO' : 'CONTROLADORIA_DESPESA_EDICAO',
        resource: 'controladoria_lancamento', resourceId: id,
      });
      return (await lancRepo.findOne({ where: { id } }))!;
    });
  }

  async removeLancamento(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.findLancamento(id);
    assertTenantAccess(atual.tenantId, requester);
    const mesRef = atual.competencia ?? atual.data;
    await this.comMesesTravados(atual.tenantId, [mesRef], async (manager) => {
      // Bloqueador C10: não apaga histórico de mês fechado.
      await this.assertPeriodoAberto(atual.tenantId, mesRef, manager);
      await manager.getRepository(ControladoriaLancamento).delete(id);
      void this.auditLogsService.log({
        tenantId: atual.tenantId, userId: requester.sub,
        action: atual.tipo === TipoLancamentoControladoria.RECEITA ? 'CONTROLADORIA_RECEITA_EXCLUSAO' : 'CONTROLADORIA_DESPESA_EXCLUSAO',
        resource: 'controladoria_lancamento', resourceId: id,
      });
    });
  }

  private async findLancamento(id: string): Promise<ControladoriaLancamento> {
    const lancamento = await this.lancamentoRepo.findOne({ where: { id } });
    if (!lancamento) throw new NotFoundException('Lançamento não encontrado');
    return lancamento;
  }
}
