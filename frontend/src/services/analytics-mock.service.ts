// Módulo Analytics: camada de Business Intelligence somente-leitura. Não
// possui fonte de dados própria — cada função aqui agrega dados que já
// existem nos módulos operacionais (Corridas, Motoristas, Passageiros,
// Pagamentos, Carteiras, Cidades — via API real — e Marketing, Marketplace,
// Corporativo, Segurança, Serviços Personalizados e Controladoria — via seus
// mocks locais). O Analytics nunca decide nada, apenas exibe (quem gera
// recomendações é o módulo IA & Insights).
import { listarCorridas, estatisticasCorridas, Corrida } from "./corridas.service";
import { corridasAgendadasService } from "./corridas-mock.service";
import { listarMotoristas, estatisticasMotoristas, Motorista } from "./motoristas.service";
import { statusOnlineMock } from "./motoristas-mock.service";
import { listarPassageiros, estatisticasPassageiros } from "./passageiros.service";
import { listarPagamentos, Payment } from "./payments.service";
import { listarCidades, City } from "./cities.service";
import { listarTenants, Tenant } from "./tenants.service";
import { despesasService, receitasManuaisService } from "./controladoria-mock.service";
import {
  campanhasService, cashbackService, indiqueGanheService, bonusMotoristaService,
} from "./marketing-mock.service";
import {
  produtosService, servicosService as marketplaceServicosService, pedidosService, comissoesService, Pedido,
} from "./marketplace-mock.service";
import {
  empresasService, contratosService, funcionariosCorporativosService, corridasCorporativasService, faturasService,
} from "./corporativo-mock.service";
import {
  ocorrenciasService as segurancaOcorrenciasService, incidentesService, fraudesService, bloqueiosService, panicoService,
} from "./seguranca-risco-mock.service";
import { servicosPersonalizadosService, resumoServicos } from "./servicos-personalizados-mock.service";
import { BarDatum } from "../modules/financeiro/components/MiniBarChart";

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const CORES = { azul: "#0055FF", roxo: "#A855F7", verde: "#00C896", ambar: "#F59E0B", rosa: "#EC4899", ciano: "#06B6D4" };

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
function media(valores: number[]): number {
  return valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : 0;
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
function mapaParaBarDatum(mapa: Map<string, number>, cor = CORES.azul, limite = 12): BarDatum[] {
  return Array.from(mapa.entries()).map(([label, value]) => ({ label, value, color: cor })).sort((a, b) => b.value - a.value).slice(0, limite);
}

async function buscarCorridasCompleto(tenantId?: string): Promise<Corrida[]> {
  const { data } = await listarCorridas({ tenantId, limit: 500 });
  return data;
}
async function buscarPagamentosCompleto(tenantId?: string): Promise<Payment[]> {
  const { data } = await listarPagamentos({ tenantId, limit: 500 });
  return data;
}

/* ─── Tela 01 — Dashboard Executivo ─────────────────────────────────────── */

export interface ExecutivoData {
  corridasHoje: number;
  corridasMes: number;
  motoristasAtivos: number;
  motoristasOnline: number;
  passageirosAtivos: number;
  receitaBruta: number;
  receitaLiquida: number;
  ticketMedio: number;
  taxaAceitacao: number;
  taxaCancelamento: number;
  tempoMedioEspera: number;
  tempoMedioCorrida: number;
  corridasPorHora: BarDatum[];
  corridasPorDia: BarDatum[];
  receitaPorDia: BarDatum[];
  receitaPorCidade: BarDatum[];
  receitaPorFranquia: BarDatum[];
  formasPagamento: BarDatum[];
  comparativoMensal: BarDatum[];
}

export async function getExecutivo(tenantId?: string, isMaster?: boolean): Promise<ExecutivoData> {
  const [corridas, motStats, motoristas, passStats, pagamentos, cidades, tenants] = await Promise.all([
    buscarCorridasCompleto(tenantId),
    estatisticasMotoristas(tenantId),
    listarMotoristas({ tenantId, status: "ATIVO", limit: 300 }),
    estatisticasPassageiros(tenantId),
    buscarPagamentosCompleto(tenantId),
    isMaster ? listarCidades() : Promise.resolve([] as City[]),
    isMaster ? listarTenants() : Promise.resolve([] as Tenant[]),
  ]);

  const aprovados = pagamentos.filter((p) => p.status === "APROVADO");
  const receitaBruta = aprovados.reduce((acc, p) => acc + Number(p.amount), 0);
  const receitaLiquida = aprovados.reduce((acc, p) => acc + Number(p.platformFee), 0);
  const finalizadas = corridas.filter((c) => c.status === "FINALIZADA");
  const canceladas = corridas.filter((c) => c.status === "CANCELADA");

  const esperas = corridas.filter((c) => c.aceitoAt).map((c) => (new Date(c.aceitoAt!).getTime() - new Date(c.createdAt).getTime()) / 60000).filter((m) => m >= 0 && m < 60);
  const duracoes = finalizadas.map((c) => c.duracaoMinutos ?? 0).filter((d) => d > 0);

  const porHora = agruparContagem(corridas, (c) => `${new Date(c.createdAt).getHours()}h`);
  const horas: BarDatum[] = Array.from({ length: 24 }).map((_, h) => ({ label: `${h}h`, value: porHora.get(`${h}h`) ?? 0, color: CORES.azul })).filter((d) => d.value > 0);

  const porDia = agruparContagem(corridas.filter((c) => isNoPeriodo(c.createdAt, 14)), (c) => new Date(c.createdAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }));
  const receitaDia = agruparSoma(aprovados.filter((p) => isNoPeriodo(p.createdAt, 14)), (p) => new Date(p.createdAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), (p) => Number(p.amount));

  const cidadePorTenant = new Map(cidades.map((c) => [c.tenantId, c.name]));
  const tenantNome = new Map(tenants.map((t) => [t.id, t.name]));
  const receitaPorCidade = isMaster ? agruparSoma(aprovados, (p) => cidadePorTenant.get(p.tenantId) ?? "Não identificada", (p) => Number(p.amount)) : new Map<string, number>();
  const receitaPorFranquia = isMaster ? agruparSoma(aprovados, (p) => tenantNome.get(p.tenantId) ?? p.tenantId, (p) => Number(p.amount)) : new Map<string, number>();

  const formasPagamento = agruparContagem(pagamentos, (p) => p.method);

  const comparativoMensal = agruparSoma(aprovados, (p) => new Date(p.createdAt).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }), (p) => Number(p.amount));

  return {
    corridasHoje: corridas.filter((c) => isHoje(c.createdAt)).length,
    corridasMes: corridas.filter((c) => isEsteMes(c.createdAt)).length,
    motoristasAtivos: motStats.ativos,
    motoristasOnline: motoristas.data.filter((m) => statusOnlineMock(m.id) !== "OFFLINE").length,
    passageirosAtivos: passStats.ativos,
    receitaBruta, receitaLiquida,
    ticketMedio: finalizadas.length ? receitaBruta / finalizadas.length : 0,
    taxaAceitacao: corridas.length ? ((corridas.length - canceladas.length) / corridas.length) * 100 : 0,
    taxaCancelamento: corridas.length ? (canceladas.length / corridas.length) * 100 : 0,
    tempoMedioEspera: media(esperas),
    tempoMedioCorrida: media(duracoes),
    corridasPorHora: horas,
    corridasPorDia: mapaParaBarDatum(porDia, CORES.azul, 14),
    receitaPorDia: mapaParaBarDatum(receitaDia, CORES.verde, 14),
    receitaPorCidade: mapaParaBarDatum(receitaPorCidade, CORES.verde, 8),
    receitaPorFranquia: mapaParaBarDatum(receitaPorFranquia, CORES.roxo, 8),
    formasPagamento: mapaParaBarDatum(formasPagamento, CORES.ciano, 6),
    comparativoMensal: mapaParaBarDatum(comparativoMensal, CORES.azul, 6),
  };
}

/* ─── Tela 02 — Operacional ──────────────────────────────────────────────── */

export interface OperacionalData {
  solicitadas: number;
  aceitas: number;
  concluidas: number;
  canceladas: number;
  tempoAtendimento: number;
  tempoEspera: number;
  tempoMedioViagem: number;
  fluxoOperacional: BarDatum[];
  aceitacaoPorHora: BarDatum[];
  cancelamentosPorMotivo: BarDatum[];
}

export async function getOperacional(tenantId?: string): Promise<OperacionalData> {
  const corridas = await buscarCorridasCompleto(tenantId);
  const canceladas = corridas.filter((c) => c.status === "CANCELADA");
  const aceitas = corridas.filter((c) => c.aceitoAt);
  const finalizadas = corridas.filter((c) => c.status === "FINALIZADA");

  const esperas = aceitas.map((c) => (new Date(c.aceitoAt!).getTime() - new Date(c.createdAt).getTime()) / 60000).filter((m) => m >= 0 && m < 60);
  const embarque = corridas.filter((c) => c.aceitoAt && c.iniciadoAt).map((c) => (new Date(c.iniciadoAt!).getTime() - new Date(c.aceitoAt!).getTime()) / 60000).filter((m) => m >= 0 && m < 60);
  const duracoes = finalizadas.map((c) => c.duracaoMinutos ?? 0).filter((d) => d > 0);

  const statusLabel: Record<string, string> = {
    SOLICITADA: "Solicitada", BUSCANDO_MOTORISTA: "Buscando Motorista", MOTORISTA_ACEITO: "Motorista Aceito",
    MOTORISTA_A_CAMINHO: "A Caminho", MOTORISTA_CHEGOU: "Chegou", EM_ANDAMENTO: "Em Andamento", FINALIZADA: "Finalizada", CANCELADA: "Cancelada",
  };
  const fluxo = agruparContagem(corridas, (c) => statusLabel[c.status] ?? c.status);

  const porHoraTotal = agruparContagem(corridas, (c) => `${new Date(c.createdAt).getHours()}h`);
  const porHoraAceitas = agruparContagem(aceitas, (c) => `${new Date(c.createdAt).getHours()}h`);
  const aceitacaoPorHora: BarDatum[] = Array.from({ length: 24 }).map((_, h) => {
    const total = porHoraTotal.get(`${h}h`) ?? 0;
    const ok = porHoraAceitas.get(`${h}h`) ?? 0;
    return { label: `${h}h`, value: total ? Math.round((ok / total) * 100) : 0, color: CORES.azul };
  }).filter((_, h) => (porHoraTotal.get(`${h}h`) ?? 0) > 0);

  const motivoLabel: Record<string, string> = {
    PASSAGEIRO_CANCELOU: "Passageiro cancelou", MOTORISTA_CANCELOU: "Motorista cancelou", TEMPO_ESGOTADO: "Tempo esgotado",
    PROBLEMA_TECNICO: "Problema técnico", MOTORISTA_NAO_ENCONTRADO: "Motorista não encontrado",
  };
  const cancelamentosPorMotivo = agruparContagem(canceladas.filter((c) => c.cancelamentoMotivo), (c) => motivoLabel[c.cancelamentoMotivo!] ?? c.cancelamentoMotivo!);

  return {
    solicitadas: corridas.length,
    aceitas: aceitas.length,
    concluidas: finalizadas.length,
    canceladas: canceladas.length,
    tempoAtendimento: media(esperas),
    tempoEspera: media(embarque),
    tempoMedioViagem: media(duracoes),
    fluxoOperacional: mapaParaBarDatum(fluxo, CORES.azul, 8),
    aceitacaoPorHora,
    cancelamentosPorMotivo: mapaParaBarDatum(cancelamentosPorMotivo, CORES.rosa, 6),
  };
}

/* ─── Tela 03 — Financeiro ───────────────────────────────────────────────── */

export interface FinanceiroData {
  receitaBruta: number;
  receitaLiquida: number;
  despesasTotal: number;
  impostos: number;
  lucroOperacional: number;
  margemOperacional: number;
  inadimplencia: number;
  receitaMensal: BarDatum[];
  receitaPorFranquia: BarDatum[];
  receitaPorCidade: BarDatum[];
  evolucaoFinanceira: BarDatum[];
}

export async function getFinanceiro(tenantId?: string, isMaster?: boolean): Promise<FinanceiroData> {
  const [pagamentos, despesas, cidades, tenants] = await Promise.all([
    buscarPagamentosCompleto(tenantId),
    despesasService.list(tenantId),
    isMaster ? listarCidades() : Promise.resolve([] as City[]),
    isMaster ? listarTenants() : Promise.resolve([] as Tenant[]),
  ]);

  const aprovados = pagamentos.filter((p) => p.status === "APROVADO");
  const receitaBruta = aprovados.reduce((acc, p) => acc + Number(p.amount), 0);
  const receitaLiquida = aprovados.reduce((acc, p) => acc + Number(p.platformFee), 0);
  const despesasPagas = despesas.filter((d) => d.status === "PAGO");
  const despesasTotal = despesasPagas.reduce((acc, d) => acc + d.valor, 0);
  const impostos = despesasPagas.filter((d) => d.categoria.toLowerCase().includes("imposto")).reduce((acc, d) => acc + d.valor, 0);
  const inadimplencia = despesas.filter((d) => d.status === "VENCIDO").reduce((acc, d) => acc + d.valor, 0);
  const lucroOperacional = receitaLiquida - despesasTotal;

  const receitaMensal = agruparSoma(aprovados, (p) => new Date(p.createdAt).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }), (p) => Number(p.amount));
  const despesaMensal = agruparSoma(despesasPagas, (d) => new Date(d.dataPagamento ?? d.competencia).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }), (d) => d.valor);

  const meses = Array.from(new Set([...receitaMensal.keys(), ...despesaMensal.keys()])).slice(-6);
  const evolucaoFinanceira: BarDatum[] = meses.map((m) => ({ label: m, value: (receitaMensal.get(m) ?? 0) - (despesaMensal.get(m) ?? 0), color: CORES.verde }));

  const cidadePorTenant = new Map(cidades.map((c) => [c.tenantId, c.name]));
  const tenantNome = new Map(tenants.map((t) => [t.id, t.name]));
  const receitaPorCidade = isMaster ? agruparSoma(aprovados, (p) => cidadePorTenant.get(p.tenantId) ?? "Não identificada", (p) => Number(p.amount)) : new Map<string, number>();
  const receitaPorFranquia = isMaster ? agruparSoma(aprovados, (p) => tenantNome.get(p.tenantId) ?? p.tenantId, (p) => Number(p.amount)) : new Map<string, number>();

  return {
    receitaBruta, receitaLiquida, despesasTotal, impostos, lucroOperacional,
    margemOperacional: receitaBruta ? (lucroOperacional / receitaBruta) * 100 : 0,
    inadimplencia,
    receitaMensal: mapaParaBarDatum(receitaMensal, CORES.azul, 6),
    receitaPorFranquia: mapaParaBarDatum(receitaPorFranquia, CORES.roxo, 8),
    receitaPorCidade: mapaParaBarDatum(receitaPorCidade, CORES.verde, 8),
    evolucaoFinanceira,
  };
}

/* ─── Tela 04 — Corridas ─────────────────────────────────────────────────── */

export interface CorridasAnalyticsData {
  total: number;
  concluidas: number;
  canceladas: number;
  agendadas: number;
  corporativas: number;
  comServicosPersonalizados: number;
  porFormaPagamento: BarDatum[];
  porHorario: BarDatum[];
  porDiaSemana: BarDatum[];
}

export async function getCorridasAnalytics(tenantId?: string): Promise<CorridasAnalyticsData> {
  const [corridas, agendadas, corporativas, resumoServ] = await Promise.all([
    buscarCorridasCompleto(tenantId),
    corridasAgendadasService.list(tenantId),
    corridasCorporativasService.list(tenantId),
    servicosPersonalizadosService.list(tenantId).then(resumoServicos),
  ]);

  const porFormaPagamento = agruparContagem(corridas.filter((c) => c.pagamentoMetodo), (c) => c.pagamentoMetodo!);
  const porHorario = agruparContagem(corridas, (c) => `${new Date(c.createdAt).getHours()}h`);
  const porDiaSemana = agruparContagem(corridas, (c) => DIAS_SEMANA[new Date(c.createdAt).getDay()]);

  return {
    total: corridas.length,
    concluidas: corridas.filter((c) => c.status === "FINALIZADA").length,
    canceladas: corridas.filter((c) => c.status === "CANCELADA").length,
    agendadas: agendadas.length,
    corporativas: corporativas.length,
    comServicosPersonalizados: resumoServ.corridasComServicos,
    porFormaPagamento: mapaParaBarDatum(porFormaPagamento, CORES.ciano, 6),
    porHorario: Array.from({ length: 24 }).map((_, h) => ({ label: `${h}h`, value: porHorario.get(`${h}h`) ?? 0, color: CORES.azul })).filter((d) => d.value > 0),
    porDiaSemana: DIAS_SEMANA.map((d) => ({ label: d, value: porDiaSemana.get(d) ?? 0, color: CORES.roxo })),
  };
}

/* ─── Tela 05 — Motoristas ───────────────────────────────────────────────── */

export interface MotoristasAnalyticsData {
  ativos: number;
  inativos: number;
  online: number;
  taxaAceitacao: number;
  taxaCancelamento: number;
  avaliacaoMedia: number;
  topFaturamento: BarDatum[];
  topCorridas: BarDatum[];
  topAvaliacoes: BarDatum[];
}

export async function getMotoristasAnalytics(tenantId?: string): Promise<MotoristasAnalyticsData> {
  const [{ data: motoristas }, corridas] = await Promise.all([
    listarMotoristas({ tenantId, limit: 300 }),
    buscarCorridasCompleto(tenantId),
  ]);

  const online = motoristas.filter((m) => statusOnlineMock(m.id) === "ONLINE").length;
  const finalizadasPorMotorista = agruparContagem(corridas.filter((c) => c.status === "FINALIZADA" && c.motoristaId), (c) => c.motoristaId!);
  const canceladasPorMotorista = agruparContagem(corridas.filter((c) => c.status === "CANCELADA" && c.motoristaId), (c) => c.motoristaId!);
  const faturamentoPorMotorista = agruparSoma(corridas.filter((c) => c.status === "FINALIZADA" && c.motoristaId), (c) => c.motoristaId!, (c) => c.valorMotorista ?? 0);

  const nome = new Map(motoristas.map((m: Motorista) => [m.id, m.name]));
  const totalCorridas = corridas.filter((c) => c.motoristaId).length;
  const totalCanceladas = corridas.filter((c) => c.status === "CANCELADA" && c.motoristaId).length;

  const rankear = (mapa: Map<string, number>, cor: string) =>
    Array.from(mapa.entries()).map(([id, value]) => ({ label: nome.get(id) ?? id, value, color: cor })).sort((a, b) => b.value - a.value).slice(0, 8);

  return {
    ativos: motoristas.filter((m) => m.status === "ATIVO").length,
    inativos: motoristas.filter((m) => m.status !== "ATIVO").length,
    online,
    taxaAceitacao: totalCorridas ? ((totalCorridas - totalCanceladas) / totalCorridas) * 100 : 0,
    taxaCancelamento: totalCorridas ? (totalCanceladas / totalCorridas) * 100 : 0,
    avaliacaoMedia: media(motoristas.map((m) => m.rating).filter((r) => r > 0)),
    topFaturamento: rankear(faturamentoPorMotorista, CORES.verde),
    topCorridas: rankear(finalizadasPorMotorista, CORES.azul),
    topAvaliacoes: [...motoristas].filter((m) => m.rating > 0).sort((a, b) => b.rating - a.rating).slice(0, 8).map((m) => ({ label: m.name, value: m.rating, color: CORES.ambar })),
    // exposto apenas para leitura acima — cancelamentosPorMotorista fica disponível se necessário no futuro
  };
}

/* ─── Tela 06 — Passageiros ──────────────────────────────────────────────── */

export interface PassageirosAnalyticsData {
  ativos: number;
  novosCadastros: number;
  inativos: number;
  ticketMedio: number;
  crescimentoBase: BarDatum[];
  frequenciaUso: BarDatum[];
}

export async function getPassageirosAnalytics(tenantId?: string): Promise<PassageirosAnalyticsData> {
  const [{ data: passageiros }, corridas] = await Promise.all([
    listarPassageiros({ tenantId, limit: 300 }),
    buscarCorridasCompleto(tenantId),
  ]);

  const finalizadas = corridas.filter((c) => c.status === "FINALIZADA");
  const receitaPorPassageiro = agruparSoma(finalizadas, (c) => c.passageiroId, (c) => c.valorTotal ?? 0);
  const ticketMedio = finalizadas.length ? finalizadas.reduce((acc, c) => acc + (c.valorTotal ?? 0), 0) / finalizadas.length : 0;

  const crescimento = agruparContagem(passageiros, (p) => new Date(p.createdAt).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }));
  const corridasPorPassageiro = agruparContagem(finalizadas, (c) => c.passageiroId);
  const faixas = { "1 corrida": 0, "2-5 corridas": 0, "6-15 corridas": 0, "16+ corridas": 0 };
  corridasPorPassageiro.forEach((qtd) => {
    if (qtd === 1) faixas["1 corrida"]++; else if (qtd <= 5) faixas["2-5 corridas"]++; else if (qtd <= 15) faixas["6-15 corridas"]++; else faixas["16+ corridas"]++;
  });

  void receitaPorPassageiro;
  return {
    ativos: passageiros.filter((p) => p.status === "ATIVO").length,
    novosCadastros: passageiros.filter((p) => isEsteMes(p.createdAt)).length,
    inativos: passageiros.filter((p) => p.status === "INATIVO").length,
    ticketMedio,
    crescimentoBase: mapaParaBarDatum(crescimento, CORES.azul, 6),
    frequenciaUso: Object.entries(faixas).map(([label, value]) => ({ label, value, color: CORES.roxo })),
  };
}

/* ─── Tela 07 — Franquias (exclusivo Matriz) ─────────────────────────────── */

export interface FranquiasAnalyticsData {
  franquiasAtivas: number;
  receitaPorFranquia: BarDatum[];
  corridasPorFranquia: BarDatum[];
  motoristasPorFranquia: BarDatum[];
  passageirosPorFranquia: BarDatum[];
}

export async function getFranquiasAnalytics(): Promise<FranquiasAnalyticsData> {
  const tenants = await listarTenants();
  const nome = new Map(tenants.map((t) => [t.id, t.name]));
  const porTenant = async <T extends { tenantId: string }>(fetcher: (tenantId: string) => Promise<T[]>) => {
    const listas = await Promise.all(tenants.map((t) => fetcher(t.id).catch(() => [] as T[])));
    return listas.map((lista, i) => ({ tenant: tenants[i], lista }));
  };

  const [corridasPorTenant, motoristasPorTenant, passageirosPorTenant, pagamentosPorTenant] = await Promise.all([
    porTenant<Corrida>((tid) => buscarCorridasCompleto(tid)),
    Promise.all(tenants.map((t) => listarMotoristas({ tenantId: t.id, limit: 1 }).then((r) => r.meta.total).catch(() => 0))),
    Promise.all(tenants.map((t) => listarPassageiros({ tenantId: t.id, limit: 1 }).then((r) => r.meta.total).catch(() => 0))),
    porTenant<Payment>((tid) => buscarPagamentosCompleto(tid)),
  ]);

  const receitaPorFranquia = pagamentosPorTenant.map(({ tenant, lista }) => ({
    label: nome.get(tenant.id) ?? tenant.name, color: CORES.verde,
    value: lista.filter((p) => p.status === "APROVADO").reduce((acc, p) => acc + Number(p.amount), 0),
  })).sort((a, b) => b.value - a.value);

  const corridasPorFranquia = corridasPorTenant.map(({ tenant, lista }) => ({ label: tenant.name, value: lista.length, color: CORES.azul })).sort((a, b) => b.value - a.value);

  return {
    franquiasAtivas: tenants.filter((t) => t.status === "ATIVO").length,
    receitaPorFranquia: receitaPorFranquia.slice(0, 10),
    corridasPorFranquia: corridasPorFranquia.slice(0, 10),
    motoristasPorFranquia: tenants.map((t, i) => ({ label: t.name, value: motoristasPorTenant[i], color: CORES.ciano })).sort((a, b) => b.value - a.value).slice(0, 10),
    passageirosPorFranquia: tenants.map((t, i) => ({ label: t.name, value: passageirosPorTenant[i], color: CORES.roxo })).sort((a, b) => b.value - a.value).slice(0, 10),
  };
}

/* ─── Tela 08 — Corporativo ──────────────────────────────────────────────── */

export interface CorporativoAnalyticsData {
  empresasConveniadas: number;
  funcionariosAtivos: number;
  corridasCorporativas: number;
  receitaCorporativa: number;
  centrosCusto: number;
  receitaPorEmpresa: BarDatum[];
  empresasMaisAtivas: BarDatum[];
}

export async function getCorporativoAnalytics(tenantId?: string): Promise<CorporativoAnalyticsData> {
  const [empresas, funcionarios, corridas, contratos] = await Promise.all([
    empresasService.list(tenantId),
    funcionariosCorporativosService.list(tenantId),
    corridasCorporativasService.list(tenantId),
    contratosService.list(tenantId),
  ]);

  const receitaPorEmpresa = agruparSoma(corridas, (c) => c.empresaNome, (c) => c.valor);
  const corridasPorEmpresa = agruparContagem(corridas, (c) => c.empresaNome);

  return {
    empresasConveniadas: empresas.filter((e) => e.status === "ATIVA").length,
    funcionariosAtivos: funcionarios.length,
    corridasCorporativas: corridas.length,
    receitaCorporativa: contratos.reduce((acc, c) => acc + c.valorContratado, 0),
    centrosCusto: new Set(funcionarios.map((f) => f.centroCustoId)).size,
    receitaPorEmpresa: mapaParaBarDatum(receitaPorEmpresa, CORES.verde, 8),
    empresasMaisAtivas: mapaParaBarDatum(corridasPorEmpresa, CORES.azul, 8),
  };
}

/* ─── Tela 09 — Marketing & Promoções ────────────────────────────────────── */

export interface MarketingAnalyticsData {
  campanhasAtivas: number;
  conversoes: number;
  cashbackUtilizado: number;
  indicacoesConvertidas: number;
  bonusMotoristas: number;
  roiCampanhas: BarDatum[];
  receitaGerada: BarDatum[];
}

export async function getMarketingAnalytics(tenantId?: string): Promise<MarketingAnalyticsData> {
  const [campanhas, cashbacks, indicacoes, bonus] = await Promise.all([
    campanhasService.list(tenantId),
    cashbackService.list(tenantId),
    indiqueGanheService.list(tenantId),
    bonusMotoristaService.list(tenantId),
  ]);

  const roi = campanhas.map((c) => ({ label: c.nome, value: c.conversoes ? Math.round((c.receitaGerada / Math.max(1, c.conversoes)) * 10) / 10 : 0, color: CORES.ambar })).sort((a, b) => b.value - a.value).slice(0, 8);
  const receitaGerada = campanhas.map((c) => ({ label: c.nome, value: c.receitaGerada, color: CORES.verde })).sort((a, b) => b.value - a.value).slice(0, 8);

  return {
    campanhasAtivas: campanhas.filter((c) => c.status === "ATIVA").length,
    conversoes: campanhas.reduce((acc, c) => acc + c.conversoes, 0),
    cashbackUtilizado: cashbacks.reduce((acc, c) => acc + c.valorUtilizado, 0),
    indicacoesConvertidas: indicacoes.length,
    bonusMotoristas: bonus.length,
    roiCampanhas: roi,
    receitaGerada,
  };
}

/* ─── Tela 10 — Marketplace ───────────────────────────────────────────────── */

export interface MarketplaceAnalyticsData {
  pedidos: number;
  produtos: number;
  servicos: number;
  comissoes: number;
  vendasPorCategoria: BarDatum[];
  receitaPorProduto: BarDatum[];
}

export async function getMarketplaceAnalytics(tenantId?: string): Promise<MarketplaceAnalyticsData> {
  const [produtos, servicos, pedidos, comissoes] = await Promise.all([
    produtosService.list(tenantId),
    marketplaceServicosService.list(tenantId),
    pedidosService.list(tenantId),
    comissoesService.list(tenantId),
  ]);

  const categoriaPorProduto = new Map(produtos.map((p) => [p.id, p.categoria]));
  const pedidosPagos = pedidos.filter((p: Pedido) => p.status === "CONCLUIDO" || p.status === "PAGO");
  const vendasPorCategoria = agruparContagem(pedidosPagos.filter((p) => p.tipoItem === "PRODUTO"), (p) => categoriaPorProduto.get(p.itemId) ?? "Outros");
  const receitaPorProduto = agruparSoma(pedidosPagos, (p) => p.itemNome, (p) => p.valor);

  return {
    pedidos: pedidos.length,
    produtos: produtos.filter((p) => p.status === "ATIVO").length,
    servicos: servicos.filter((s) => s.status === "ATIVO").length,
    comissoes: comissoes.reduce((acc, c) => acc + c.valorGerado, 0),
    vendasPorCategoria: mapaParaBarDatum(vendasPorCategoria, CORES.azul, 8),
    receitaPorProduto: mapaParaBarDatum(receitaPorProduto, CORES.verde, 8),
  };
}

/* ─── Tela 11 — Serviços Personalizados ──────────────────────────────────── */

export interface ServicosPersonalizadosAnalyticsData {
  contratados: number;
  receitaTotal: number;
  maisUtilizado: string | null;
  taxaUtilizacao: number;
  receitaPorServico: BarDatum[];
}

export async function getServicosPersonalizadosAnalytics(tenantId?: string): Promise<ServicosPersonalizadosAnalyticsData> {
  const servicos = await servicosPersonalizadosService.list(tenantId);
  const resumo = resumoServicos(servicos);
  return {
    contratados: resumo.corridasComServicos,
    receitaTotal: resumo.receitaTotal,
    maisUtilizado: resumo.maisUtilizado,
    taxaUtilizacao: resumo.taxaUtilizacao,
    receitaPorServico: servicos.map((s) => ({ label: s.nome, value: s.receita, color: s.cor })).sort((a, b) => b.value - a.value).slice(0, 10),
  };
}

/* ─── Tela 12 — Segurança ─────────────────────────────────────────────────── */

export interface SegurancaAnalyticsData {
  ocorrencias: number;
  incidentes: number;
  bloqueios: number;
  fraudesDetectadas: number;
  panicoAcionado: number;
  ocorrenciasPorRegiao: BarDatum[];
  incidentesPorCategoria: BarDatum[];
}

export async function getSegurancaAnalytics(tenantId?: string): Promise<SegurancaAnalyticsData> {
  const [ocorrencias, incidentes, fraudes, bloqueios, panico] = await Promise.all([
    segurancaOcorrenciasService.list(tenantId),
    incidentesService.list(tenantId),
    fraudesService.list(tenantId),
    bloqueiosService.list(tenantId),
    panicoService.list(tenantId),
  ]);

  const porRegiao = agruparContagem(ocorrencias, (o) => `${o.cidade}${o.bairro ? ` — ${o.bairro}` : ""}`);
  const porNivel = agruparContagem(incidentes, (i) => i.classificacao);

  return {
    ocorrencias: ocorrencias.length,
    incidentes: incidentes.length,
    bloqueios: bloqueios.filter((b) => b.ativo).length,
    fraudesDetectadas: fraudes.length,
    panicoAcionado: panico.length,
    ocorrenciasPorRegiao: mapaParaBarDatum(porRegiao, CORES.rosa, 8),
    incidentesPorCategoria: mapaParaBarDatum(porNivel, CORES.ambar, 6),
  };
}

/* ─── Tela 14 — Comparativos (exclusivo Matriz) ──────────────────────────── */

export interface ComparativoFranquia {
  nome: string;
  corridas: number;
  receita: number;
  motoristas: number;
  passageiros: number;
}

export async function getComparativos(): Promise<ComparativoFranquia[]> {
  const franquias = await getFranquiasAnalytics();
  const receita = new Map(franquias.receitaPorFranquia.map((d) => [d.label, d.value]));
  const corridasMap = new Map(franquias.corridasPorFranquia.map((d) => [d.label, d.value]));
  const motoristasMap = new Map(franquias.motoristasPorFranquia.map((d) => [d.label, d.value]));
  const passageirosMap = new Map(franquias.passageirosPorFranquia.map((d) => [d.label, d.value]));
  const nomes = new Set([...receita.keys(), ...corridasMap.keys(), ...motoristasMap.keys(), ...passageirosMap.keys()]);
  return Array.from(nomes).map((nome) => ({
    nome,
    corridas: corridasMap.get(nome) ?? 0,
    receita: receita.get(nome) ?? 0,
    motoristas: motoristasMap.get(nome) ?? 0,
    passageiros: passageirosMap.get(nome) ?? 0,
  }));
}

/* ─── Tela 17 — Auditoria ─────────────────────────────────────────────────── */

export interface LogAuditoriaAnalytics {
  id: string;
  tenantId?: string;
  autor: string;
  acao: string;
  modulo: string;
  registroAfetado: string;
  dataHora: string;
}

const KEY_AUDITORIA_ANALYTICS = "techdriver-analytics-auditoria";

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
function readList<T>(key: string): T[] {
  const raw = localStorage.getItem(key);
  if (!raw) return [];
  try { return JSON.parse(raw) as T[]; } catch { return []; }
}
function writeList<T>(key: string, list: T[]): void {
  localStorage.setItem(key, JSON.stringify(list));
}

const SEED_AUDITORIA: Omit<LogAuditoriaAnalytics, "id">[] = [
  { autor: "Sistema", acao: "Acesso ao Dashboard Executivo", modulo: "Dashboard Executivo", registroAfetado: "—", dataHora: new Date(Date.now() - 3600e3).toISOString() },
  { autor: "Sistema", acao: "Exportação de relatório (CSV)", modulo: "Exportações", registroAfetado: "financeiro-analytics", dataHora: new Date(Date.now() - 7200e3).toISOString() },
];

export const auditoriaAnalyticsService = {
  async list(tenantId?: string): Promise<LogAuditoriaAnalytics[]> {
    await new Promise((r) => setTimeout(r, 80));
    const raw = readList<LogAuditoriaAnalytics>(KEY_AUDITORIA_ANALYTICS);
    const all = raw.length ? raw : SEED_AUDITORIA.map((s) => ({ ...s, id: genId("aud") }));
    if (!raw.length) writeList(KEY_AUDITORIA_ANALYTICS, all);
    return [...(tenantId ? all.filter((l) => !l.tenantId || l.tenantId === tenantId) : all)].sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime());
  },
  async registrar(payload: Omit<LogAuditoriaAnalytics, "id" | "dataHora">): Promise<LogAuditoriaAnalytics> {
    const all = await this.list();
    const novo: LogAuditoriaAnalytics = { ...payload, id: genId("aud"), dataHora: new Date().toISOString() };
    const atualizado = [novo, ...all];
    writeList(KEY_AUDITORIA_ANALYTICS, atualizado);
    return novo;
  },
};

/* ─── Faturas (usado pela tela Corporativo no futuro, exposto por completude) ── */
export { faturasService };
