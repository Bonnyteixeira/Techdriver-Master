import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { ControladoriaLancamento } from './entities/controladoria-lancamento.entity';
import { Setting } from '../settings/entities/setting.entity';
import { MASTER_ROLES } from '../roles/roles.enum';
import { RequestingUser } from '../billing-plans/billing-plans.service';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';
import { encryptedColumn } from '../common/crypto/encrypted-column.transformer';

// Parâmetro de rede não secreto, legível também dentro de transação de franquia.
async function aliquotaDeRede(db: { query: (sql: string, p?: unknown[]) => Promise<any> }): Promise<string | undefined> {
  const [row] = await db.query('SELECT app_config_de_rede($1) AS v', ['CONTROLADORIA_ALIQUOTA_IMPOSTOS']);
  return row?.v == null ? undefined : (encryptedColumn.from(row.v) as string);
}

export type RegimeContabil = 'competencia' | 'caixa';

export interface DreLinha { conta: string; valor: number; grupo?: string; origem?: string; }
export interface DreResultado {
  escopo: 'TENANT' | 'REDE';
  tenantId: string | null;
  periodo: string; // AAAA-MM
  regime: RegimeContabil;
  receitaBruta: number;
  deducoes: number;
  impostos: number;
  estornos: number;
  receitaLiquida: number;
  custos: number;
  despesas: number;
  resultadoOperacional: number;
  ebitda: number;
  lucroLiquido: number;
  margemBruta: number;
  margemOperacional: number;
  margemLiquida: number;
  aliquotaImpostos: number;
  linhas: DreLinha[];
}

const r2 = (n: any) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// FASE 2 — Motor de Controladoria no backend (bloqueadores C1/C2/C4).
// TODA agregação financeira oficial acontece aqui, em SQL, sem `limit` e sem
// depender do frontend. Datas são SEMPRE reais (created_at / paid_at /
// reference_date / start_date / competencia) — nunca `new Date()`.
@Injectable()
export class ControladoriaAggregationService {
  constructor(
    @InjectRepository(ControladoriaLancamento)
    private readonly lancamentoRepo: Repository<ControladoriaLancamento>,
    @InjectRepository(Setting)
    private readonly settingRepo: Repository<Setting>,
  ) {}

  private get db() {
    return this.lancamentoRepo.manager;
  }

  // GATE 4 — snapshot atômico: quando `fecharPeriodo` calcula a DRE DENTRO da
  // transação de fechamento, passa o EntityManager da transação. Todas as
  // ~11 queries da agregação passam a rodar na MESMA conexão da transação
  // (nada de conexão extra do pool → sem deadlock) e enxergam exatamente o
  // estado que a transação vê. Sem manager, usa a conexão padrão (leitura ao
  // vivo, chamadas do controller).
  private ctx(manager?: EntityManager) {
    const db = manager ?? this.db;
    const settingRepo = manager ? manager.getRepository(Setting) : this.settingRepo;
    return {
      db,
      scalar: async (sql: string, params: any[]): Promise<number> => {
        const [row] = await db.query(sql, params);
        return r2(row?.total ?? 0);
      },
      aliquota: async (tenantId: string | null): Promise<number> => {
        const parse = (v: string | undefined): number | null => {
          const n = Number(v);
          return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
        };
        if (tenantId) {
          const own = await settingRepo.findOne({ where: { tenantId, key: 'CONTROLADORIA_ALIQUOTA_IMPOSTOS' } });
          const v = parse(own?.value);
          if (v !== null) return v;
        }
        // RLS Fase C: a alíquota GLOBAL é linha de rede (privada à franquia) e
        // esta leitura pode estar DENTRO da transação do fechamento — lida pela
        // função SECURITY DEFINER restrita a CONTROLADORIA_* (migration
        // 1700000184000) e decifrada pelo mesmo transformer da entidade.
        return parse(await aliquotaDeRede(db)) ?? 0;
      },
    };
  }

  resolveScope(user: RequestingUser, tenantIdParam?: string): string | undefined {
    return resolveTenantScope(user, tenantIdParam);
  }

  private periodoBounds(ano: number, mes: number): { inicio: string; fim: string; label: string } {
    if (!(ano >= 2000 && ano <= 2100) || !(mes >= 1 && mes <= 12)) {
      throw new BadRequestException('Período inválido — informe ano (2000-2100) e mês (1-12).');
    }
    const inicio = `${ano}-${String(mes).padStart(2, '0')}-01`;
    const proxAno = mes === 12 ? ano + 1 : ano;
    const proxMes = mes === 12 ? 1 : mes + 1;
    const fim = `${proxAno}-${String(proxMes).padStart(2, '0')}-01`;
    return { inicio, fim, label: `${ano}-${String(mes).padStart(2, '0')}` };
  }

  private async scalar(sql: string, params: any[]): Promise<number> {
    const [row] = await this.db.query(sql, params);
    return r2(row?.total ?? 0);
  }

  // Alíquota de impostos: `settings` por tenant, com fallback global, default 0.
  // Bloqueador C3: sai do localStorage. Sem configuração → 0 (não inventa 8%).
  // Lê VIA REPOSITÓRIO (não raw SQL): `settings.value` tem transformer de
  // criptografia em repouso — raw SQL devolveria o ciphertext.
  private async getAliquota(tenantId: string | null): Promise<number> {
    const parse = (v: string | undefined): number | null => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
    };
    if (tenantId) {
      const own = await this.settingRepo.findOne({ where: { tenantId, key: 'CONTROLADORIA_ALIQUOTA_IMPOSTOS' } });
      const v = parse(own?.value);
      if (v !== null) return v;
    }
    const global = { value: await aliquotaDeRede(this.db) };
    return parse(global?.value) ?? 0;
  }

  // ─────────────────────────────────────────────────────────────────────
  // DRE de uma FRANQUIA (perspectiva: receita = comissão retida, base líquida —
  // mesma convenção que o frontend já declarava: "receita da plataforma por
  // corrida = platformFee retido, não o valor bruto").
  // ─────────────────────────────────────────────────────────────────────
  async dreTenant(tenantId: string, ano: number, mes: number, regime: RegimeContabil, manager?: EntityManager): Promise<DreResultado> {
    const { inicio, fim, label } = this.periodoBounds(ano, mes);
    const p = [tenantId, inicio, fim];
    const q = this.ctx(manager);

    // Receita — comissão retida pela franquia (COMISSAO na carteira do tenant)
    const comissaoRetida = await q.scalar(
      `SELECT COALESCE(SUM(wt.amount),0) total
       FROM wallet_transactions wt JOIN wallets w ON w.id = wt.wallet_id
       WHERE wt.tenant_id = $1 AND wt.type = 'COMISSAO' AND w.owner_type = 'TENANT'
         AND wt.status = 'CONCLUIDO' AND wt.created_at >= $2 AND wt.created_at < $3`, p);

    // Assinaturas de motoristas do tenant ativas no mês (competência) / não há
    // registro de pagamento de assinatura → no regime de caixa cai pro mesmo
    // reconhecimento mensal (limitação documentada).
    const assinaturas = await q.scalar(
      `SELECT COALESCE(SUM(pl.value),0) total
       FROM driver_subscriptions s
       JOIN motoristas m ON m.id = s.driver_id
       JOIN driver_billing_plans pl ON pl.id = s.plan_id
       WHERE m.tenant_id = $1 AND s.started_at < $3
         AND (s.expires_at IS NULL OR s.expires_at >= $2)`, p);

    // Diárias
    const diarias = regime === 'caixa'
      ? await q.scalar(
          `SELECT COALESCE(SUM(value),0) total FROM driver_daily_payments
           WHERE tenant_id = $1 AND status = 'PAGA' AND paid_at >= $2 AND paid_at < $3`, p)
      : await q.scalar(
          `SELECT COALESCE(SUM(value),0) total FROM driver_daily_payments
           WHERE tenant_id = $1 AND reference_date >= $2::date AND reference_date < $3::date`, p);

    // Receitas manuais
    const receitasManuais = regime === 'caixa'
      ? await q.scalar(
          `SELECT COALESCE(SUM(valor),0) total FROM controladoria_lancamentos
           WHERE tenant_id = $1 AND tipo = 'RECEITA' AND data >= $2::date AND data < $3::date`, p)
      : await q.scalar(
          `SELECT COALESCE(SUM(valor),0) total FROM controladoria_lancamentos
           WHERE tenant_id = $1 AND tipo = 'RECEITA'
             AND COALESCE(competencia, data) >= $2::date AND COALESCE(competencia, data) < $3::date`, p);

    const receitaBruta = r2(comissaoRetida + assinaturas + diarias + receitasManuais);

    // Deduções
    const estornos = await q.scalar(
      `SELECT COALESCE(SUM(wt.amount),0) total
       FROM wallet_transactions wt JOIN wallets w ON w.id = wt.wallet_id
       WHERE wt.tenant_id = $1 AND wt.type = 'ESTORNO' AND w.owner_type = 'TENANT'
         AND wt.status = 'CONCLUIDO' AND wt.created_at >= $2 AND wt.created_at < $3`, p);
    const aliquota = await q.aliquota(tenantId);
    const impostos = r2(receitaBruta * (aliquota / 100));
    const deducoes = r2(impostos + estornos);
    const receitaLiquida = r2(receitaBruta - deducoes);

    // Custos operacionais da franquia (Model A: repasse ao motorista NÃO é
    // custo, porque a receita da franquia é só a comissão). Cashback é custo de
    // marketing da REDE, não da franquia → 0 aqui.
    const custos = 0;

    // Despesas
    const royaltyMatriz = await q.scalar(
      `SELECT COALESCE(SUM(wt.amount),0) total
       FROM wallet_transactions wt JOIN wallets w ON w.id = wt.wallet_id
       WHERE wt.tenant_id = $1 AND wt.type = 'ROYALTY' AND w.owner_type = 'TENANT'
         AND wt.status = 'CONCLUIDO' AND wt.created_at >= $2 AND wt.created_at < $3`, p);

    // Taxa de suporte (mensalidade de plataforma) — reconhecida 1×/mês se o
    // contrato está ativo e já iniciou até o fim do mês.
    const taxaSuporte = await q.scalar(
      `SELECT COALESCE(SUM(monthly_fee),0) total FROM franchisee_royalties
       WHERE tenant_id = $1 AND active = true
         AND (start_date IS NULL OR start_date < $2::date)`, [tenantId, fim]);

    // Taxa de implantação — reconhecida SÓ no mês da data de adesão (bloqueador C5).
    const taxaImplantacao = await q.scalar(
      `SELECT COALESCE(SUM(setup_fee),0) total FROM franchisee_royalties
       WHERE tenant_id = $1 AND start_date >= $2::date AND start_date < $3::date`, p);

    const despesasManuais = regime === 'caixa'
      ? await q.scalar(
          `SELECT COALESCE(SUM(valor),0) total FROM controladoria_lancamentos
           WHERE tenant_id = $1 AND tipo = 'DESPESA' AND (status IS NULL OR status <> 'CANCELADO')
             AND COALESCE(data_pagamento, data) >= $2::date AND COALESCE(data_pagamento, data) < $3::date`, p)
      : await q.scalar(
          `SELECT COALESCE(SUM(valor),0) total FROM controladoria_lancamentos
           WHERE tenant_id = $1 AND tipo = 'DESPESA' AND (status IS NULL OR status <> 'CANCELADO')
             AND COALESCE(competencia, vencimento, data) >= $2::date AND COALESCE(competencia, vencimento, data) < $3::date`, p);

    const despesas = r2(royaltyMatriz + taxaSuporte + taxaImplantacao + despesasManuais);

    const resultadoOperacional = r2(receitaLiquida - custos - despesas);

    return this.montarResultado({
      escopo: 'TENANT', tenantId, periodo: label, regime, receitaBruta, impostos, estornos, deducoes,
      receitaLiquida, custos, despesas, resultadoOperacional, aliquota,
      linhas: [
        { conta: 'Comissão retida de corridas', valor: r2(comissaoRetida), grupo: 'RECEITA', origem: 'wallet_transactions COMISSAO (carteira franquia)' },
        { conta: 'Assinaturas de motoristas', valor: r2(assinaturas), grupo: 'RECEITA', origem: 'driver_subscriptions × driver_billing_plans (mês ativo)' },
        { conta: 'Diárias', valor: r2(diarias), grupo: 'RECEITA', origem: `driver_daily_payments (${regime})` },
        { conta: 'Receitas manuais', valor: r2(receitasManuais), grupo: 'RECEITA', origem: 'controladoria_lancamentos RECEITA' },
        { conta: `(-) Impostos (${aliquota}%)`, valor: -impostos, grupo: 'DEDUCAO', origem: 'settings CONTROLADORIA_ALIQUOTA_IMPOSTOS' },
        { conta: '(-) Estornos', valor: -r2(estornos), grupo: 'DEDUCAO', origem: 'wallet_transactions ESTORNO (carteira franquia)' },
        { conta: '(-) Royalty à Matriz', valor: -r2(royaltyMatriz), grupo: 'DESPESA', origem: 'wallet_transactions ROYALTY (carteira franquia)' },
        { conta: '(-) Taxa de suporte (mensalidade)', valor: -r2(taxaSuporte), grupo: 'DESPESA', origem: 'franchisee_royalties.monthly_fee' },
        { conta: '(-) Taxa de implantação', valor: -r2(taxaImplantacao), grupo: 'DESPESA', origem: 'franchisee_royalties.setup_fee (mês da adesão)' },
        { conta: '(-) Despesas manuais', valor: -r2(despesasManuais), grupo: 'DESPESA', origem: 'controladoria_lancamentos DESPESA' },
      ],
    });
  }

  // ─────────────────────────────────────────────────────────────────────
  // DRE da MATRIZ (rede) — receita da plataforma. Bloqueador C4: usa APENAS os
  // baldes MUTUAMENTE EXCLUSIVOS (mesmo alinhamento de WalletsService.resumoMatriz),
  // NUNCA `platform_fee + royaltyEstimado`.
  // ─────────────────────────────────────────────────────────────────────
  async dreMatriz(ano: number, mes: number, regime: RegimeContabil, manager?: EntityManager): Promise<DreResultado> {
    const { inicio, fim, label } = this.periodoBounds(ano, mes);
    const q = this.ctx(manager);
    const p = [inicio, fim];

    const fatiaPorCorrida = await q.scalar(
      `SELECT COALESCE(SUM(amount),0) total FROM wallet_transactions
       WHERE type = 'ROYALTY' AND status = 'CONCLUIDO' AND reference_type = 'ROYALTY_RIDE_SPLIT'
         AND created_at >= $1 AND created_at < $2`, p);
    const royaltyMensal = await q.scalar(
      `SELECT COALESCE(SUM(amount),0) total FROM wallet_transactions
       WHERE type = 'ROYALTY' AND status = 'CONCLUIDO'
         AND (reference_type = 'ROYALTY_MONTHLY' OR reference_type IS NULL)
         AND created_at >= $1 AND created_at < $2`, p);
    const mensalidades = await q.scalar(
      `SELECT COALESCE(SUM(monthly_fee),0) total FROM franchisee_royalties
       WHERE active = true AND (start_date IS NULL OR start_date < $1::date)`, [fim]);
    const setupFees = await q.scalar(
      `SELECT COALESCE(SUM(setup_fee),0) total FROM franchisee_royalties
       WHERE start_date >= $1::date AND start_date < $2::date`, p);
    const receitasManuaisRede = regime === 'caixa'
      ? await q.scalar(
          `SELECT COALESCE(SUM(valor),0) total FROM controladoria_lancamentos
           WHERE tenant_id IS NULL AND tipo = 'RECEITA' AND data >= $1::date AND data < $2::date`, p)
      : await q.scalar(
          `SELECT COALESCE(SUM(valor),0) total FROM controladoria_lancamentos
           WHERE tenant_id IS NULL AND tipo = 'RECEITA'
             AND COALESCE(competencia, data) >= $1::date AND COALESCE(competencia, data) < $2::date`, p);

    const receitaBruta = r2(fatiaPorCorrida + royaltyMensal + mensalidades + setupFees + receitasManuaisRede);

    const aliquota = await q.aliquota(null);
    const impostos = r2(receitaBruta * (aliquota / 100));
    const deducoes = impostos;
    const receitaLiquida = r2(receitaBruta - deducoes);

    // Custo de marketing da rede: cashback concedido a passageiros.
    const cashback = await q.scalar(
      `SELECT COALESCE(SUM(amount),0) total FROM wallet_transactions
       WHERE type = 'CASHBACK' AND status = 'CONCLUIDO' AND created_at >= $1 AND created_at < $2`, p);
    const custos = r2(cashback);

    const despesasManuaisRede = regime === 'caixa'
      ? await q.scalar(
          `SELECT COALESCE(SUM(valor),0) total FROM controladoria_lancamentos
           WHERE tenant_id IS NULL AND tipo = 'DESPESA' AND (status IS NULL OR status <> 'CANCELADO')
             AND COALESCE(data_pagamento, data) >= $1::date AND COALESCE(data_pagamento, data) < $2::date`, p)
      : await q.scalar(
          `SELECT COALESCE(SUM(valor),0) total FROM controladoria_lancamentos
           WHERE tenant_id IS NULL AND tipo = 'DESPESA' AND (status IS NULL OR status <> 'CANCELADO')
             AND COALESCE(competencia, vencimento, data) >= $1::date AND COALESCE(competencia, vencimento, data) < $2::date`, p);
    const despesas = r2(despesasManuaisRede);

    const resultadoOperacional = r2(receitaLiquida - custos - despesas);

    return this.montarResultado({
      escopo: 'REDE', tenantId: null, periodo: label, regime, receitaBruta, impostos, estornos: 0, deducoes,
      receitaLiquida, custos, despesas, resultadoOperacional, aliquota,
      linhas: [
        { conta: 'Fatia da plataforma por corrida', valor: r2(fatiaPorCorrida), grupo: 'RECEITA', origem: "wallet_transactions ROYALTY / reference_type='ROYALTY_RIDE_SPLIT'" },
        { conta: 'Royalty contratual mensal (resíduo)', valor: r2(royaltyMensal), grupo: 'RECEITA', origem: "wallet_transactions ROYALTY / reference_type='ROYALTY_MONTHLY'" },
        { conta: 'Mensalidades de plataforma', valor: r2(mensalidades), grupo: 'RECEITA', origem: 'franchisee_royalties.monthly_fee (contratos ativos)' },
        { conta: 'Taxas de implantação', valor: r2(setupFees), grupo: 'RECEITA', origem: 'franchisee_royalties.setup_fee (mês da adesão)' },
        { conta: 'Receitas manuais (rede)', valor: r2(receitasManuaisRede), grupo: 'RECEITA', origem: 'controladoria_lancamentos RECEITA tenant_id IS NULL' },
        { conta: `(-) Impostos (${aliquota}%)`, valor: -impostos, grupo: 'DEDUCAO' },
        { conta: '(-) Cashback concedido', valor: -r2(cashback), grupo: 'CUSTO', origem: 'wallet_transactions CASHBACK' },
        { conta: '(-) Despesas manuais (rede)', valor: -r2(despesasManuaisRede), grupo: 'DESPESA' },
      ],
    });
  }

  private montarResultado(x: Omit<DreResultado, 'ebitda' | 'lucroLiquido' | 'margemBruta' | 'margemOperacional' | 'margemLiquida' | 'aliquotaImpostos'> & { aliquota: number }): DreResultado {
    const lucroBruto = r2(x.receitaLiquida - x.custos);
    const margemBruta = x.receitaLiquida > 0 ? r2((lucroBruto / x.receitaLiquida) * 100) : 0;
    const margemOperacional = x.receitaLiquida > 0 ? r2((x.resultadoOperacional / x.receitaLiquida) * 100) : 0;
    const margemLiquida = x.receitaBruta > 0 ? r2((x.resultadoOperacional / x.receitaBruta) * 100) : 0;
    return {
      escopo: x.escopo, tenantId: x.tenantId, periodo: x.periodo, regime: x.regime,
      receitaBruta: x.receitaBruta, deducoes: x.deducoes, impostos: x.impostos, estornos: x.estornos,
      receitaLiquida: x.receitaLiquida, custos: x.custos, despesas: x.despesas,
      resultadoOperacional: x.resultadoOperacional,
      // EBITDA gerencial: sem depreciação/amortização/juros modelados no
      // domínio, coincide com o resultado operacional (documentado, não inventado).
      ebitda: x.resultadoOperacional, lucroLiquido: x.resultadoOperacional,
      margemBruta, margemOperacional, margemLiquida, aliquotaImpostos: x.aliquota,
      linhas: x.linhas,
    };
  }

  // Roteador: master sem tenant → DRE da rede; caso contrário DRE do tenant.
  async dre(user: RequestingUser, tenantIdParam: string | undefined, ano: number, mes: number, regime: RegimeContabil): Promise<DreResultado> {
    const scoped = this.resolveScope(user, tenantIdParam);
    if (scoped) return this.dreTenant(scoped, ano, mes, regime);
    return this.dreMatriz(ano, mes, regime);
  }

  // ─────────────────────────────────────────────────────────────────────
  // CONSOLIDAÇÃO Matriz → Franquias, com eliminações intercompany EXPLÍCITAS
  // (bloqueador C4 / prompt §21,§31).
  // ─────────────────────────────────────────────────────────────────────
  async consolidacao(user: RequestingUser, ano: number, mes: number, regime: RegimeContabil): Promise<{
    periodo: string; regime: RegimeContabil;
    franquias: { tenantId: string; nome: string; dre: DreResultado }[];
    matriz: DreResultado;
    eliminacoes: { descricao: string; valor: number }[];
    consolidado: { receitaBruta: number; receitaLiquida: number; custos: number; despesas: number; resultadoOperacional: number };
  }> {
    if (!MASTER_ROLES.includes(user.role)) {
      throw new BadRequestException('Consolidação é restrita a papéis de Matriz');
    }
    const { label } = this.periodoBounds(ano, mes);
    const tenants: { id: string; name: string }[] = await this.db.query(
      `SELECT id, name FROM tenants ORDER BY name`,
    );

    const franquias: { tenantId: string; nome: string; dre: DreResultado }[] = [];
    for (const t of tenants) {
      franquias.push({ tenantId: t.id, nome: t.name, dre: await this.dreTenant(t.id, ano, mes, regime) });
    }
    const matriz = await this.dreMatriz(ano, mes, regime);

    // Eliminações: royalty/taxas são RECEITA da Matriz e DESPESA da franquia —
    // a mesma transação intercompany. Some as duas pontas e elimina.
    const royaltyFranquias = r2(franquias.reduce((s, f) => {
      const l = f.dre.linhas.find((x) => x.conta === '(-) Royalty à Matriz');
      return s + Math.abs(l?.valor ?? 0);
    }, 0));
    const taxaSuporteFranquias = r2(franquias.reduce((s, f) => {
      const l = f.dre.linhas.find((x) => x.conta === '(-) Taxa de suporte (mensalidade)');
      return s + Math.abs(l?.valor ?? 0);
    }, 0));
    const taxaImplFranquias = r2(franquias.reduce((s, f) => {
      const l = f.dre.linhas.find((x) => x.conta === '(-) Taxa de implantação');
      return s + Math.abs(l?.valor ?? 0);
    }, 0));
    const eliminacoes = [
      { descricao: 'Royalty franquia ↔ Matriz', valor: royaltyFranquias },
      { descricao: 'Taxa de suporte franquia ↔ Matriz', valor: taxaSuporteFranquias },
      { descricao: 'Taxa de implantação franquia ↔ Matriz', valor: taxaImplFranquias },
    ];
    const totalElim = r2(royaltyFranquias + taxaSuporteFranquias + taxaImplFranquias);

    const somaFranq = (sel: (d: DreResultado) => number) => r2(franquias.reduce((s, f) => s + sel(f.dre), 0));
    const consolidado = {
      receitaBruta: r2(somaFranq((d) => d.receitaBruta) + matriz.receitaBruta - totalElim),
      receitaLiquida: r2(somaFranq((d) => d.receitaLiquida) + matriz.receitaLiquida - totalElim),
      custos: r2(somaFranq((d) => d.custos) + matriz.custos),
      despesas: r2(somaFranq((d) => d.despesas) + matriz.despesas - totalElim),
      resultadoOperacional: 0,
    };
    consolidado.resultadoOperacional = r2(consolidado.receitaLiquida - consolidado.custos - consolidado.despesas);

    return { periodo: label, regime, franquias, matriz, eliminacoes, consolidado };
  }

  // ─────────────────────────────────────────────────────────────────────
  // FLUXO DE CAIXA — só caixa. Saldo inicial = saldo final do período anterior.
  // ─────────────────────────────────────────────────────────────────────
  async fluxoCaixa(user: RequestingUser, tenantIdParam: string | undefined, ano: number, mes: number): Promise<{
    periodo: string; saldoInicial: number; entradas: number; saidas: number; saldoFinal: number;
    linhas: { grupo: string; descricao: string; valor: number }[];
  }> {
    const scoped = this.resolveScope(user, tenantIdParam);
    const { inicio, fim, label } = this.periodoBounds(ano, mes);

    const movimento = async (ini: string, f: string): Promise<{ entradas: number; saidas: number; linhas: { grupo: string; descricao: string; valor: number }[] }> => {
      const linhas: { grupo: string; descricao: string; valor: number }[] = [];
      const tParam = scoped ? [scoped, ini, f] : [ini, f];
      const tFilter = scoped ? 'wt.tenant_id = $1 AND ' : '';
      const off = scoped ? 1 : 0;

      // Entradas de caixa: créditos na carteira (COMISSAO/CREDITO/BONUS) + diárias pagas
      const creditos = await this.scalar(
        `SELECT COALESCE(SUM(wt.amount),0) total FROM wallet_transactions wt
         WHERE ${tFilter} wt.type IN ('COMISSAO','CREDITO','BONUS') AND wt.status = 'CONCLUIDO'
           AND wt.created_at >= $${off + 1} AND wt.created_at < $${off + 2}`, tParam);
      const diariasPagas = await this.scalar(
        `SELECT COALESCE(SUM(value),0) total FROM driver_daily_payments
         WHERE ${scoped ? 'tenant_id = $1 AND ' : ''} status = 'PAGA' AND paid_at >= $${off + 1} AND paid_at < $${off + 2}`, tParam);
      const receitasManuais = await this.scalar(
        `SELECT COALESCE(SUM(valor),0) total FROM controladoria_lancamentos
         WHERE ${scoped ? 'tenant_id = $1 AND ' : 'tenant_id IS NULL AND '} tipo='RECEITA' AND data >= $${off + 1}::date AND data < $${off + 2}::date`, tParam);

      // Saídas: débitos (SAQUE/ROYALTY/ESTORNO/DEBITO/CASHBACK) + despesas pagas
      const debitos = await this.scalar(
        `SELECT COALESCE(SUM(wt.amount),0) total FROM wallet_transactions wt
         WHERE ${tFilter} wt.type IN ('SAQUE','ROYALTY','ESTORNO','DEBITO','CASHBACK') AND wt.status = 'CONCLUIDO'
           AND wt.created_at >= $${off + 1} AND wt.created_at < $${off + 2}`, tParam);
      const despesasPagas = await this.scalar(
        `SELECT COALESCE(SUM(valor),0) total FROM controladoria_lancamentos
         WHERE ${scoped ? 'tenant_id = $1 AND ' : 'tenant_id IS NULL AND '} tipo='DESPESA' AND status='PAGO'
           AND COALESCE(data_pagamento, data) >= $${off + 1}::date AND COALESCE(data_pagamento, data) < $${off + 2}::date`, tParam);

      linhas.push(
        { grupo: 'ENTRADA', descricao: 'Créditos de carteira (comissão/repasse)', valor: creditos },
        { grupo: 'ENTRADA', descricao: 'Diárias pagas', valor: diariasPagas },
        { grupo: 'ENTRADA', descricao: 'Receitas manuais', valor: receitasManuais },
        { grupo: 'SAIDA', descricao: 'Débitos de carteira (saque/royalty/estorno/cashback)', valor: -debitos },
        { grupo: 'SAIDA', descricao: 'Despesas pagas', valor: -despesasPagas },
      );
      return { entradas: r2(creditos + diariasPagas + receitasManuais), saidas: r2(debitos + despesasPagas), linhas };
    };

    // Saldo inicial = tudo o que já aconteceu ANTES do início do período
    const historico = await movimento('1970-01-01', inicio);
    const saldoInicial = r2(historico.entradas - historico.saidas);
    const doMes = await movimento(inicio, fim);
    const saldoFinal = r2(saldoInicial + doMes.entradas - doMes.saidas);

    return { periodo: label, saldoInicial, entradas: doMes.entradas, saidas: doMes.saidas, saldoFinal, linhas: doMes.linhas };
  }

  // ─────────────────────────────────────────────────────────────────────
  // INDICADORES — todos no MESMO período e regime da DRE. Bloqueador C23.
  // ─────────────────────────────────────────────────────────────────────
  async indicadores(user: RequestingUser, tenantIdParam: string | undefined, ano: number, mes: number, regime: RegimeContabil) {
    const dre = await this.dre(user, tenantIdParam, ano, mes, regime);
    const scoped = this.resolveScope(user, tenantIdParam);
    const { inicio, fim } = this.periodoBounds(ano, mes);

    const corridasFinalizadas = await this.scalar(
      `SELECT COUNT(*)::numeric total FROM corridas
       WHERE status = 'FINALIZADA' AND finalizado_at >= $${scoped ? 2 : 1} AND finalizado_at < $${scoped ? 3 : 2}
         ${scoped ? 'AND tenant_id = $1' : ''}`, scoped ? [scoped, inicio, fim] : [inicio, fim]);
    const motoristasAtivos = await this.scalar(
      `SELECT COUNT(*)::numeric total FROM motoristas WHERE status = 'ATIVO' ${scoped ? 'AND tenant_id = $1' : ''}`,
      scoped ? [scoped] : []);

    const ticketMedio = corridasFinalizadas > 0 ? r2(dre.receitaBruta / corridasFinalizadas) : 0;
    const receitaPorMotorista = motoristasAtivos > 0 ? r2(dre.receitaBruta / motoristasAtivos) : 0;
    const pontoEquilibrio = r2(dre.custos + dre.despesas);

    return {
      periodo: dre.periodo, regime,
      receitaBruta: dre.receitaBruta, receitaLiquida: dre.receitaLiquida,
      custos: dre.custos, despesas: dre.despesas,
      resultadoOperacional: dre.resultadoOperacional, ebitda: dre.ebitda,
      margemBruta: dre.margemBruta, margemOperacional: dre.margemOperacional, margemLiquida: dre.margemLiquida,
      corridasFinalizadas, motoristasAtivos, ticketMedio, receitaPorMotorista, pontoEquilibrio,
    };
  }

  // ─────────────────────────────────────────────────────────────────────
  // RECONCILIAÇÃO — confronta cada linha da DRE com a soma independente na
  // origem. Prompt §23. Tolerância R$ 0,01.
  // ─────────────────────────────────────────────────────────────────────
  async reconciliacao(user: RequestingUser, tenantIdParam: string | undefined, ano: number, mes: number, regime: RegimeContabil) {
    const scoped = this.resolveScope(user, tenantIdParam);
    const dre = scoped ? await this.dreTenant(scoped, ano, mes, regime) : await this.dreMatriz(ano, mes, regime);
    const { inicio, fim } = this.periodoBounds(ano, mes);

    const itens: { indicador: string; controladoria: number; origem: number; diferenca: number; status: 'OK' | 'DIVERGENTE' }[] = [];
    const add = (indicador: string, controladoria: number, origem: number) => {
      const diferenca = r2(controladoria - origem);
      itens.push({ indicador, controladoria: r2(controladoria), origem: r2(origem), diferenca, status: Math.abs(diferenca) <= 0.01 ? 'OK' : 'DIVERGENTE' });
    };

    if (scoped) {
      const comissao = dre.linhas.find((l) => l.conta === 'Comissão retida de corridas')?.valor ?? 0;
      const origemComissao = await this.scalar(
        `SELECT COALESCE(SUM(wt.amount),0) total FROM wallet_transactions wt JOIN wallets w ON w.id = wt.wallet_id
         WHERE wt.tenant_id = $1 AND wt.type='COMISSAO' AND w.owner_type='TENANT' AND wt.status='CONCLUIDO'
           AND wt.created_at >= $2 AND wt.created_at < $3`, [scoped, inicio, fim]);
      add('Comissão retida', comissao, origemComissao);

      const royalty = Math.abs(dre.linhas.find((l) => l.conta === '(-) Royalty à Matriz')?.valor ?? 0);
      const origemRoyalty = await this.scalar(
        `SELECT COALESCE(SUM(wt.amount),0) total FROM wallet_transactions wt JOIN wallets w ON w.id = wt.wallet_id
         WHERE wt.tenant_id = $1 AND wt.type='ROYALTY' AND w.owner_type='TENANT' AND wt.status='CONCLUIDO'
           AND wt.created_at >= $2 AND wt.created_at < $3`, [scoped, inicio, fim]);
      add('Royalty à Matriz', royalty, origemRoyalty);
    } else {
      const fatia = dre.linhas.find((l) => l.conta === 'Fatia da plataforma por corrida')?.valor ?? 0;
      const origemFatia = await this.scalar(
        `SELECT COALESCE(SUM(amount),0) total FROM wallet_transactions
         WHERE type='ROYALTY' AND status='CONCLUIDO' AND reference_type='ROYALTY_RIDE_SPLIT'
           AND created_at >= $1 AND created_at < $2`, [inicio, fim]);
      add('Fatia da plataforma por corrida', fatia, origemFatia);

      // Anti dupla-contagem (C4): a fatia por corrida NÃO pode também estar em platform_fee somado como receita.
      const platformFeeTotal = await this.scalar(
        `SELECT COALESCE(SUM(platform_fee),0) total FROM payments WHERE status='APROVADO' AND created_at >= $1 AND created_at < $2`, [inicio, fim]);
      itens.push({
        indicador: 'Anti-dupla-contagem: receita Matriz NÃO usa SUM(platform_fee)',
        controladoria: dre.receitaBruta, origem: platformFeeTotal,
        diferenca: r2(dre.receitaBruta - platformFeeTotal),
        status: dre.receitaBruta <= platformFeeTotal + 0.01 || platformFeeTotal === 0 ? 'OK' : 'DIVERGENTE',
      });
    }

    const conservacao = dre.linhas.reduce((s, l) => s + l.valor, 0);
    add('Conservação: Σ linhas da DRE = resultado operacional', dre.resultadoOperacional, conservacao);

    const status = itens.every((i) => i.status === 'OK') ? 'RECONCILIADO' : 'DIVERGENTE';
    return { periodo: dre.periodo, regime, escopo: dre.escopo, status, itens };
  }
}
