// Camada de agregação do Dashboard Corporativo — mesmo espírito do
// analytics-mock.service.ts: nunca inventa números, apenas deriva o que já
// existe nos serviços operacionais reais (Corridas, Motoristas, Passageiros,
// Pagamentos, Cidades, Tenants, Franquias, Contratos) e nos mocks locais já
// usados por outros módulos (Marketing, Plataforma & Integrações).
import { listarCorridas, estatisticasCorridas } from "./corridas.service";
import { listarMotoristas, estatisticasMotoristas } from "./motoristas.service";
import { listarPassageiros } from "./passageiros.service";
import { listarCidades } from "./cities.service";
import { listarTenants, Tenant } from "./tenants.service";
import { listarPagamentos } from "./payments.service";
import { listarVeiculos, VeiculoCategoria } from "./veiculos.service";
import { getDashboardFranqueado, getFinancialSummary } from "./franchisees.service";
import { contractsService } from "./contracts.service";
import { campanhasService } from "./marketing-mock.service";
import { integracoesIaService, whatsappService } from "./plataforma-integracoes-mock.service";
// Achado real (Auditoria Enterprise Platinum): mesmo achado do Dashboard de
// Plataforma & Integrações — o gatewaysService legado (blob JSON em
// `settings`) nunca é escrito desde que a tela real de Gateways migrou pro
// backend payment-providers, então o alerta CRÍTICO "Integrações com Erro"
// nunca conseguia detectar um gateway real em erro.
import { gatewaysService } from "./payment-providers.service";
import { CATEGORIA_LABEL } from "../modules/central-operacional-live/components/types";
import { BarDatum } from "../modules/financeiro/components/MiniBarChart";

function isNoPeriodo(iso: string, dias: number): boolean {
  const diff = Date.now() - new Date(iso).getTime();
  return diff >= 0 && diff <= dias * 86_400_000;
}
function isHoje(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate();
}
function isEsteMes(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth();
}
function agruparContagem<T>(itens: T[], chave: (item: T) => string): Map<string, number> {
  const mapa = new Map<string, number>();
  itens.forEach((item) => { const k = chave(item); mapa.set(k, (mapa.get(k) ?? 0) + 1); });
  return mapa;
}
function agruparSoma<T>(itens: T[], chave: (item: T) => string, valor: (item: T) => number): Map<string, number> {
  const mapa = new Map<string, number>();
  itens.forEach((item) => { const k = chave(item); mapa.set(k, (mapa.get(k) ?? 0) + valor(item)); });
  return mapa;
}
function mapaParaBarDatum(mapa: Map<string, number>, cor: string, limite = 12): BarDatum[] {
  return Array.from(mapa.entries()).map(([label, value]) => ({ label, value, color: cor })).sort((a, b) => b.value - a.value).slice(0, limite);
}

/* ─── Evolução da Rede (crescimento cumulativo real, por data de criação) ── */

export type PeriodoEvolucao = "7D" | "30D" | "90D" | "12M";
type Granularidade = "DIA" | "SEMANA" | "MES";

function configPeriodo(periodo: PeriodoEvolucao): { granularidade: Granularidade; quantidade: number } {
  if (periodo === "7D") return { granularidade: "DIA", quantidade: 7 };
  if (periodo === "30D") return { granularidade: "DIA", quantidade: 30 };
  if (periodo === "90D") return { granularidade: "SEMANA", quantidade: 13 };
  return { granularidade: "MES", quantidade: 12 };
}

function gerarBuckets(granularidade: Granularidade, quantidade: number): { label: string; fim: Date }[] {
  const hoje = new Date();
  return Array.from({ length: quantidade }).map((_, idx) => {
    const i = quantidade - 1 - idx;
    const fim = new Date(hoje);
    if (granularidade === "DIA") fim.setDate(hoje.getDate() - i);
    else if (granularidade === "SEMANA") fim.setDate(hoje.getDate() - i * 7);
    else fim.setMonth(hoje.getMonth() - i);
    const label = granularidade === "MES"
      ? fim.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" })
      : fim.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    return { label, fim };
  });
}

function curvaCumulativa(itens: { createdAt?: string }[], buckets: { label: string; fim: Date }[], cor: string): BarDatum[] {
  const datas = itens.map((i) => i.createdAt).filter((d): d is string => !!d).map((d) => new Date(d).getTime());
  return buckets.map(({ label, fim }) => ({ label, value: datas.filter((t) => t <= fim.getTime()).length, color: cor }));
}

export interface EvolucaoRedeData {
  motoristas: BarDatum[];
  passageiros: BarDatum[];
  franquias: BarDatum[];
  cidades: BarDatum[];
}

export async function getEvolucaoRede(tenantId: string | undefined, isMaster: boolean, periodo: PeriodoEvolucao): Promise<EvolucaoRedeData> {
  const { granularidade, quantidade } = configPeriodo(periodo);
  const buckets = gerarBuckets(granularidade, quantidade);
  const [{ data: motoristas }, { data: passageiros }, cidades, tenants] = await Promise.all([
    listarMotoristas({ tenantId, limit: 500 }),
    listarPassageiros({ tenantId, limit: 500 }),
    listarCidades(tenantId ? { tenantId } : undefined),
    isMaster ? listarTenants() : Promise.resolve([] as Tenant[]),
  ]);
  return {
    motoristas: curvaCumulativa(motoristas, buckets, "#0055FF"),
    passageiros: curvaCumulativa(passageiros, buckets, "#A855F7"),
    cidades: curvaCumulativa(cidades, buckets, "#00C896"),
    franquias: isMaster ? curvaCumulativa(tenants, buckets, "#F59E0B") : [],
  };
}

/* ─── Corridas por granularidade ─────────────────────────────────────────── */

export type GranularidadeCorridas = "HORA" | "DIA" | "SEMANA" | "MES";

export async function getCorridasPorGranularidade(tenantId: string | undefined, granularidade: GranularidadeCorridas): Promise<BarDatum[]> {
  const { data: corridas } = await listarCorridas({ tenantId, limit: 500 });
  if (granularidade === "HORA") {
    const porHora = agruparContagem(corridas, (c) => `${new Date(c.createdAt).getHours()}h`);
    return Array.from({ length: 24 }).map((_, h) => ({ label: `${h}h`, value: porHora.get(`${h}h`) ?? 0, color: "#0055FF" })).filter((d) => d.value > 0);
  }
  if (granularidade === "DIA") {
    const porDia = agruparContagem(corridas.filter((c) => isNoPeriodo(c.createdAt, 14)), (c) => new Date(c.createdAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }));
    return mapaParaBarDatum(porDia, "#0055FF", 14);
  }
  if (granularidade === "SEMANA") {
    const buckets = gerarBuckets("SEMANA", 12);
    return buckets.map(({ label, fim }) => {
      const inicio = new Date(fim); inicio.setDate(fim.getDate() - 6);
      const value = corridas.filter((c) => { const d = new Date(c.createdAt); return d >= inicio && d <= fim; }).length;
      return { label, value, color: "#0055FF" };
    });
  }
  const porMes = agruparContagem(corridas, (c) => new Date(c.createdAt).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }));
  return mapaParaBarDatum(porMes, "#0055FF", 12);
}

/* ─── Receita por granularidade ("por Franquia" fica a cargo do getExecutivo) ── */

export type GranularidadeReceita = "DIARIA" | "SEMANAL" | "MENSAL";

export async function getReceitaPorGranularidade(tenantId: string | undefined, granularidade: GranularidadeReceita): Promise<BarDatum[]> {
  const { data: pagamentos } = await listarPagamentos({ tenantId, status: "APROVADO", limit: 500 });
  if (granularidade === "DIARIA") {
    const porDia = agruparSoma(pagamentos.filter((p) => isNoPeriodo(p.createdAt, 14)), (p) => new Date(p.createdAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), (p) => Number(p.amount));
    return mapaParaBarDatum(porDia, "#00C896", 14);
  }
  if (granularidade === "SEMANAL") {
    const buckets = gerarBuckets("SEMANA", 12);
    return buckets.map(({ label, fim }) => {
      const inicio = new Date(fim); inicio.setDate(fim.getDate() - 6);
      const value = pagamentos.filter((p) => { const d = new Date(p.createdAt); return d >= inicio && d <= fim; }).reduce((acc, p) => acc + Number(p.amount), 0);
      return { label, value, color: "#00C896" };
    });
  }
  const porMes = agruparSoma(pagamentos, (p) => new Date(p.createdAt).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }), (p) => Number(p.amount));
  return mapaParaBarDatum(porMes, "#00C896", 12);
}

/* ─── Categorias mais utilizadas (proxy via Veículo — Corrida não tem categoria própria, mesmo fallback do Analytics) ── */

export async function getCategoriasMaisUtilizadas(tenantId?: string): Promise<BarDatum[]> {
  const [{ data: corridas }, { data: veiculos }] = await Promise.all([
    listarCorridas({ tenantId, limit: 500 }),
    listarVeiculos({ tenantId, limit: 500 }),
  ]);
  const categoriaPorVeiculo = new Map(veiculos.map((v) => [v.id, v.categoria]));
  const contagem = agruparContagem(
    corridas.filter((c) => c.veiculoId && categoriaPorVeiculo.has(c.veiculoId)),
    (c) => CATEGORIA_LABEL[categoriaPorVeiculo.get(c.veiculoId!) as VeiculoCategoria]
  );
  return mapaParaBarDatum(contagem, "#F59E0B", 6);
}

/* ─── Ranking de Franquias (exclusivo Matriz) ────────────────────────────── */

export type ModoRanking = "RECEITA" | "CRESCIMENTO" | "CORRIDAS" | "MOTORISTAS";

export interface FranquiaRanking {
  tenantId: string;
  nome: string;
  cidade: string | null;
  corridas: number;
  motoristas: number;
  receita: number;
  crescimento: number | null;
}

export async function getRankingFranquias(tenants: Tenant[], modo: ModoRanking): Promise<FranquiaRanking[]> {
  const agora = new Date();
  const mesAnterior = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);

  const linhas = await Promise.all(tenants.map(async (t) => {
    const stats = await getDashboardFranqueado(t.id).catch(() => null);
    let crescimento: number | null = null;
    if (modo === "CRESCIMENTO") {
      const [atual, passado] = await Promise.all([
        getFinancialSummary(t.id, agora.getMonth() + 1, agora.getFullYear()).catch(() => null),
        getFinancialSummary(t.id, mesAnterior.getMonth() + 1, mesAnterior.getFullYear()).catch(() => null),
      ]);
      const receitaAtual = atual?.receitaBruta ?? 0;
      const receitaAnterior = passado?.receitaBruta ?? 0;
      crescimento = receitaAnterior > 0 ? ((receitaAtual - receitaAnterior) / receitaAnterior) * 100 : null;
    }
    return {
      tenantId: t.id, nome: t.name, cidade: t.city ?? null,
      corridas: stats?.totalCorridas ?? 0, motoristas: stats?.motoristasAtivos ?? 0, receita: stats?.faturamento ?? 0,
      crescimento,
    };
  }));

  const chave: Record<ModoRanking, (l: FranquiaRanking) => number> = {
    RECEITA: (l) => l.receita, CRESCIMENTO: (l) => l.crescimento ?? -Infinity, CORRIDAS: (l) => l.corridas, MOTORISTAS: (l) => l.motoristas,
  };
  return [...linhas].sort((a, b) => chave[modo](b) - chave[modo](a));
}

/* ─── Crescimento da Rede (% de receita vs. mês anterior) ────────────────── */

export interface CrescimentoRedeData {
  percentual: number | null;
  atual: number;
  anterior: number;
}

export async function getCrescimentoRede(tenantId: string | undefined, isMaster: boolean, tenants: Tenant[]): Promise<CrescimentoRedeData> {
  const agora = new Date();
  const mesAnterior = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);

  if (isMaster) {
    const somas = await Promise.all(tenants.map(async (t) => {
      const [atualR, anteriorR] = await Promise.all([
        getFinancialSummary(t.id, agora.getMonth() + 1, agora.getFullYear()).catch(() => null),
        getFinancialSummary(t.id, mesAnterior.getMonth() + 1, mesAnterior.getFullYear()).catch(() => null),
      ]);
      return { atual: atualR?.receitaBruta ?? 0, anterior: anteriorR?.receitaBruta ?? 0 };
    }));
    const atual = somas.reduce((acc, s) => acc + s.atual, 0);
    const anterior = somas.reduce((acc, s) => acc + s.anterior, 0);
    return { atual, anterior, percentual: anterior > 0 ? ((atual - anterior) / anterior) * 100 : null };
  }

  const [atualR, anteriorR] = await Promise.all([
    getFinancialSummary(tenantId!, agora.getMonth() + 1, agora.getFullYear()).catch(() => null),
    getFinancialSummary(tenantId!, mesAnterior.getMonth() + 1, mesAnterior.getFullYear()).catch(() => null),
  ]);
  const atual = atualR?.receitaBruta ?? 0;
  const anterior = anteriorR?.receitaBruta ?? 0;
  return { atual, anterior, percentual: anterior > 0 ? ((atual - anterior) / anterior) * 100 : null };
}

/* ─── Alertas Inteligentes ────────────────────────────────────────────────── */

export interface AlertaInteligente {
  id: string;
  tipo: "CRITICO" | "ALTO" | "MEDIO";
  titulo: string;
  descricao: string;
}

export async function getAlertasInteligentes(
  tenantId: string | undefined,
  isMaster: boolean,
  franquiasRanking?: FranquiaRanking[],
): Promise<AlertaInteligente[]> {
  const alertas: AlertaInteligente[] = [];

  const [motStats, { data: pendentesPagamento }, { data: motoristas }, { data: veiculos }, corridas] = await Promise.all([
    estatisticasMotoristas(tenantId).catch(() => ({ total: 0, ativos: 0, pendentes: 0, suspensos: 0 })),
    listarPagamentos({ tenantId, status: "PENDENTE", limit: 500 }),
    listarMotoristas({ tenantId, limit: 500 }),
    listarVeiculos({ tenantId, limit: 500 }),
    listarCorridas({ tenantId, limit: 500 }).then((r) => r.data),
  ]);

  if (motStats.pendentes > 0) {
    alertas.push({ id: "motoristas-pendentes", tipo: "MEDIO", titulo: "Motoristas Pendentes", descricao: `${motStats.pendentes} motorista(s) aguardando aprovação de cadastro.` });
  }

  const em30Dias = Date.now() + 30 * 86_400_000;
  const vencendo = (data: string | null | undefined) => !!data && new Date(data).getTime() >= Date.now() && new Date(data).getTime() <= em30Dias;
  const documentosVencendo = motoristas.filter((m) => vencendo(m.cnhExpiry)).length
    + veiculos.filter((v) => vencendo(v.vistoriaExpiry)).length
    + veiculos.filter((v) => vencendo(v.seguroExpiry)).length;
  if (documentosVencendo > 0) {
    alertas.push({ id: "documentos-vencendo", tipo: "ALTO", titulo: "Documentos Vencendo", descricao: `${documentosVencendo} documento(s) — CNH, vistoria ou seguro — vencem nos próximos 30 dias.` });
  }

  if (pendentesPagamento.length > 0) {
    alertas.push({ id: "pagamentos-pendentes", tipo: "ALTO", titulo: "Pagamentos Pendentes", descricao: `${pendentesPagamento.length} pagamento(s) aguardando confirmação.` });
  }

  const agora = Date.now();
  const seteDias = 7 * 86_400_000;
  const recentes = corridas.filter((c) => agora - new Date(c.createdAt).getTime() <= seteDias).length;
  const anteriores = corridas.filter((c) => { const diff = agora - new Date(c.createdAt).getTime(); return diff > seteDias && diff <= seteDias * 2; }).length;
  if (anteriores >= 5 && recentes < anteriores * 0.8) {
    const queda = Math.round((1 - recentes / anteriores) * 100);
    alertas.push({ id: "queda-corridas", tipo: "ALTO", titulo: "Queda de Corridas", descricao: `Volume de corridas caiu ${queda}% na última semana em comparação com a semana anterior.` });
  }

  if (isMaster) {
    const [gateways, integracoesIa, whatsapp] = await Promise.all([
      gatewaysService.list(), integracoesIaService.list(), whatsappService.get(),
    ]);
    const comErro = gateways.filter((g) => g.status === "ERRO").length
      + integracoesIa.filter((i) => i.status === "ERRO").length
      + (whatsapp.status === "ERRO" ? 1 : 0);
    if (comErro > 0) {
      alertas.push({ id: "integracoes-erro", tipo: "CRITICO", titulo: "Integrações com Erro", descricao: `${comErro} integração(ões) reportando erro em Plataforma & Integrações.` });
    }

    if (franquiasRanking) {
      const semMovimento = franquiasRanking.filter((f) => f.corridas === 0);
      if (semMovimento.length > 0) {
        alertas.push({
          id: "franquias-sem-movimento", tipo: "ALTO", titulo: "Franquias sem Movimento",
          descricao: `${semMovimento.length} franquia(s) sem nenhuma corrida registrada: ${semMovimento.slice(0, 3).map((f) => f.nome).join(", ")}${semMovimento.length > 3 ? "…" : ""}.`,
        });
      }
    }
  }

  return alertas;
}

/* ─── Atividades Recentes (timeline consolidada) ─────────────────────────── */

export interface AtividadeRecente {
  id: string;
  tipo: string;
  titulo: string;
  descricao: string;
  dataHora: string;
}

export async function getAtividadesRecentes(tenantId: string | undefined, isMaster: boolean): Promise<AtividadeRecente[]> {
  const [{ data: motoristas }, cidades, tenants, contratos, campanhas, gateways, integracoesIa] = await Promise.all([
    listarMotoristas({ tenantId, status: "ATIVO", limit: 100 }),
    listarCidades(tenantId ? { tenantId } : undefined),
    isMaster ? listarTenants() : Promise.resolve([] as Tenant[]),
    contractsService.list({ tenantId, status: "ATIVO" }).catch(() => []),
    campanhasService.list(tenantId).catch(() => []),
    isMaster ? gatewaysService.list() : Promise.resolve([]),
    isMaster ? integracoesIaService.list() : Promise.resolve([]),
  ]);

  const itens: AtividadeRecente[] = [];

  motoristas.slice().sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()).slice(0, 5)
    .forEach((m) => itens.push({ id: `mot-${m.id}`, tipo: "MOTORISTA", titulo: "Novo Motorista Aprovado", descricao: m.name, dataHora: m.updatedAt }));

  cidades.slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 5)
    .forEach((c) => itens.push({ id: `cid-${c.id}`, tipo: "CIDADE", titulo: "Nova Cidade Ativada", descricao: c.name, dataHora: c.createdAt }));

  if (isMaster) {
    tenants.filter((t) => t.createdAt).slice().sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime()).slice(0, 5)
      .forEach((t) => itens.push({ id: `ten-${t.id}`, tipo: "FRANQUIA", titulo: "Nova Franquia Cadastrada", descricao: t.name, dataHora: t.createdAt! }));
  }

  contratos.filter((c) => c.signedAt).slice().sort((a, b) => new Date(b.signedAt!).getTime() - new Date(a.signedAt!).getTime()).slice(0, 5)
    .forEach((c) => itens.push({ id: `con-${c.id}`, tipo: "CONTRATO", titulo: "Contrato Assinado", descricao: c.title, dataHora: c.signedAt! }));

  campanhas.slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 5)
    .forEach((c) => itens.push({ id: `camp-${c.id}`, tipo: "CAMPANHA", titulo: "Campanha Criada", descricao: c.nome, dataHora: c.createdAt }));

  if (isMaster) {
    [...gateways.map((g) => ({ id: g.id, nome: g.nome, criadoEm: g.criadoEm })), ...integracoesIa.map((i) => ({ id: i.id, nome: i.nome, criadoEm: i.criadoEm }))]
      .sort((a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime()).slice(0, 5)
      .forEach((i) => itens.push({ id: `int-${i.id}`, tipo: "INTEGRACAO", titulo: "Integração Configurada", descricao: i.nome, dataHora: i.criadoEm }));
  }

  return itens.sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime()).slice(0, 15);
}

/* ─── Resumo Financeiro ───────────────────────────────────────────────────── */

export interface ResumoFinanceiroData {
  receitaMes: number;
  receitaOntem: number;
  receitaHoje: number;
  ticketMedio: number;
  receitaPorCorrida: number;
}

export async function getResumoFinanceiro(tenantId?: string): Promise<ResumoFinanceiroData> {
  const [{ data: pagamentos }, corridasStats] = await Promise.all([
    listarPagamentos({ tenantId, status: "APROVADO", limit: 500 }),
    estatisticasCorridas(tenantId),
  ]);

  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const ontemInicio = new Date(hoje); ontemInicio.setDate(hoje.getDate() - 1);

  const receitaMes = pagamentos.filter((p) => isEsteMes(p.createdAt)).reduce((acc, p) => acc + Number(p.amount), 0);
  const receitaHoje = pagamentos.filter((p) => isHoje(p.createdAt)).reduce((acc, p) => acc + Number(p.amount), 0);
  const receitaOntem = pagamentos.filter((p) => { const d = new Date(p.createdAt); return d >= ontemInicio && d < hoje; }).reduce((acc, p) => acc + Number(p.amount), 0);
  const receitaTotal = pagamentos.reduce((acc, p) => acc + Number(p.amount), 0);

  return {
    receitaMes, receitaOntem, receitaHoje,
    ticketMedio: pagamentos.length ? receitaTotal / pagamentos.length : 0,
    receitaPorCorrida: corridasStats.finalizadas ? corridasStats.receitaTotal / corridasStats.finalizadas : 0,
  };
}
