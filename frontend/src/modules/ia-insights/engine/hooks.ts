import { useEffect, useMemo, useState } from "react";
import { useVisibilidadeModulos } from "../../../hooks/useVisibilidadeModulos";
import { estatisticasCorridas, motoristasRanking } from "../../../services/corridas.service";
import { estatisticasMotoristas } from "../../../services/motoristas.service";
import { estatisticasPassageiros } from "../../../services/passageiros.service";
import { listarVeiculos } from "../../../services/veiculos.service";
import { listarCidades, City } from "../../../services/cities.service";
import { controladoriaMotorService } from "../../../services/controladoria.service";
import { useReceitasAutomaticas } from "../../controladoria/hooks";
import {
  licencasService, contratosService, autorizacoesService, calcularStatusVencimento, Contrato, Licenca, Autorizacao,
} from "../../../services/juridico-mock.service";
import {
  ComercialStats, FinanceiroStats, JuridicoPendencia, JuridicoStats, MotoristasStats, OperacionalStats,
  PassageirosStats, Serie,
} from "./types";
import { Analise, analisarComercial, analisarFinanceiro, analisarJuridico, analisarMotoristas, analisarOperacional, analisarPassageiros } from "./rules";

type TenantRef = { id: string; name: string };

function contarPor<T>(itens: T[], chave: (item: T) => string): Serie[] {
  const mapa = new Map<string, number>();
  itens.forEach((item) => {
    const k = chave(item);
    mapa.set(k, (mapa.get(k) ?? 0) + 1);
  });
  return Array.from(mapa.entries()).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

function noMes(iso: string, offsetMeses = 0): boolean {
  const alvo = new Date(); alvo.setDate(1); alvo.setMonth(alvo.getMonth() - offsetMeses);
  const d = new Date(iso);
  return d.getFullYear() === alvo.getFullYear() && d.getMonth() === alvo.getMonth();
}

function nomeTenant(tenantId: string, isMaster: boolean, tenants: TenantRef[]): string {
  if (!isMaster) return "Sua Franquia";
  return tenants.find((t) => t.id === tenantId)?.name ?? "Franquia";
}

// GATE IA & INSIGHTS (§16/§17) — a antiga tela de Configurações tinha 10
// toggles de "módulos monitorados" em localStorage que não filtravam nada de
// verdade (todo hook buscava tudo, sempre). A fonte real de "esse domínio
// está habilitado para este tenant?" já existe e já é aplicada em todo o
// resto da plataforma: `Tenant.enabledModules`, a mesma que a Sidebar usa via
// `useVisibilidadeModulos`. Cada domínio do motor passa a checar essa fonte
// única — Matriz continua sempre vendo tudo (mesmo bypass de
// `useVisibilidadeModulos`), franquia sem o módulo habilitado não vê stat,
// insight, alerta nem oportunidade nenhuma daquele domínio (nem "zero
// calculado" nem erro — o domínio simplesmente não se aplica). A busca em si
// continua acontecendo (o dado é sempre do próprio tenant, nunca de outro —
// não é fronteira de segurança, é enforcement de entitlement de produto;
// vários domínios nem têm gate de módulo próprio no backend, ex. Controladoria
// de propósito, então a busca teria sucesso mesmo desabilitado); só a
// EXPOSIÇÃO do resultado (stats/analise/loading) respeita a habilitação —
// deliberadamente sem `if` condicional dentro do efeito, pra não cair no
// padrão de setState condicional dentro de useEffect.
function useDominioHabilitado(...moduleIds: string[]): boolean {
  const podeVer = useVisibilidadeModulos();
  return moduleIds.some((moduleId) => podeVer({ moduleId }));
}

// Algumas regras em rules.ts emitem um insight "está tudo bem" mesmo com stats
// zeradas (ex.: analisarPassageiros sempre comenta a taxa de retenção,
// analisarJuridico sempre comenta ausência de pendência) — correto quando o
// domínio foi buscado e genuinamente não tem nada, mas enganoso quando o
// domínio nem deveria aparecer por não estar habilitado pro tenant. Por isso a
// análise (nunca as stats cruas, que continuam refletindo o que foi buscado)
// é explicitamente zerada quando desabilitado.
const ANALISE_VAZIA: Analise = { insights: [], alertas: [], oportunidades: [] };

const STATS_OPERACIONAL_VAZIAS: OperacionalStats = {
  totalCorridas: 0, finalizadas: 0, canceladas: 0, taxaCancelamento: 0, receitaTotal: 0,
  enderecoTopo: null, horaPico: null, tempoMedioAceiteMin: null,
  demandaPorHora: [], demandaPorEndereco: [], corridasPorDia: [], demandaPorCategoriaFrota: [],
};
const STATS_FINANCEIRO_VAZIAS: FinanceiroStats = {
  receitaMes: 0, despesaMes: 0, receitaMesAnterior: 0, despesaMesAnterior: 0,
  lucroOperacional: 0, lucroOperacionalAnterior: 0, margemLiquida: 0, margemLiquidaAnterior: 0, fluxoCaixa: 0,
};
const STATS_COMERCIAL_VAZIAS: ComercialStats = { franquias: [], cidadesInativas: [] };
const STATS_MOTORISTAS_VAZIAS: MotoristasStats = { total: 0, ativos: 0, inativos: 0, documentacaoVencendo: [], melhoresAvaliacoes: [], maiorCancelamento: [] };
const STATS_PASSAGEIROS_VAZIAS: PassageirosStats = { total: 0, ativos: 0, inativos: 0, novos: 0, recorrentes: 0, taxaRetencao: 0, concentracaoPorCidade: [], horariosPreferenciais: [] };
const STATS_JURIDICO_VAZIAS: JuridicoStats = { licencasAtivas: 0, licencasVencendo: 0, contratosVencendo: 0, pendencias: [], franquiasIrregulares: [] };

/* ══════════════════════════ OPERACIONAL ═══════════════════════════════════ */

// GATE IA & INSIGHTS v2 (§1/§2/§11) — achado real de escalabilidade/correção:
// esse hook buscava as 500 corridas MAIS RECENTES (`ORDER BY created_at DESC`
// no backend) e computava demanda-por-hora/endereço/dia e tempo-médio-de-
// aceite reduzindo esse array no navegador. Numa franquia com mais de ~70
// corridas/dia isso já deixa de cobrir os últimos 7 dias inteiros — o gráfico
// "Corridas por Dia (últimos 7 dias)" ficava silenciosamente errado pra
// qualquer franquia de porte médio/grande, sem nenhum aviso. As 4 agregações
// agora vêm prontas de `GET /corridas/stats` (SQL, `GROUP BY`, sem cap de
// linhas — ver `CorridasService.getStats`) — o hook não busca mais a lista
// crua de corridas.
export function useOperacionalInsights(tenantId: string | undefined) {
  const habilitado = useDominioHabilitado("corridas");
  const [statsBase, setStatsBase] = useState({
    total: 0, finalizadas: 0, canceladas: 0, receitaTotal: 0,
    demandaPorHora: [] as Serie[], demandaPorEndereco: [] as Serie[], corridasPorDia: [] as Serie[],
    tempoMedioAceiteMin: null as number | null,
  });
  const [categoriasFrota, setCategoriasFrota] = useState<Serie[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    setLoading(true);
    setErro(false);
    Promise.all([
      estatisticasCorridas(tenantId),
      listarVeiculos({ tenantId, limit: 300 }),
    ]).then(([stats, veicRes]) => {
      setStatsBase({
        total: stats.total, finalizadas: stats.finalizadas, canceladas: stats.canceladas, receitaTotal: stats.receitaTotal,
        demandaPorHora: stats.demandaPorHora ?? [], demandaPorEndereco: stats.demandaPorEndereco ?? [],
        corridasPorDia: stats.corridasPorDia ?? [], tempoMedioAceiteMin: stats.tempoMedioAceiteMin ?? null,
      });
      setCategoriasFrota(contarPor(veicRes.data, (v) => v.categoria));
    }).catch(() => setErro(true)).finally(() => setLoading(false));
  }, [tenantId]);

  const stats: OperacionalStats = useMemo(() => {
    const taxaCancelamento = statsBase.total > 0 ? (statsBase.canceladas / statsBase.total) * 100 : 0;
    const enderecoTopo = [...statsBase.demandaPorEndereco].sort((a, b) => b.value - a.value)[0] ?? null;
    const horaTopo = [...statsBase.demandaPorHora].sort((a, b) => b.value - a.value)[0] ?? null;

    return {
      totalCorridas: statsBase.total,
      finalizadas: statsBase.finalizadas,
      canceladas: statsBase.canceladas,
      taxaCancelamento,
      receitaTotal: statsBase.receitaTotal,
      enderecoTopo,
      horaPico: horaTopo,
      tempoMedioAceiteMin: statsBase.tempoMedioAceiteMin,
      demandaPorHora: statsBase.demandaPorHora,
      demandaPorEndereco: statsBase.demandaPorEndereco,
      corridasPorDia: statsBase.corridasPorDia,
      demandaPorCategoriaFrota: categoriasFrota,
    };
  }, [statsBase, categoriasFrota]);

  const analise: Analise = useMemo(() => (habilitado ? analisarOperacional(stats) : ANALISE_VAZIA), [stats, habilitado]);

  return { stats: habilitado ? stats : STATS_OPERACIONAL_VAZIAS, analise, loading: habilitado && loading, erro: habilitado && erro, habilitado };
}

/* ══════════════════════════ FINANCEIRO ═════════════════════════════════════ */

export function useFinanceiroInsights(tenantId: string | undefined, _isMaster: boolean, _tenants: TenantRef[]) {
  // GATE 3 (§39/§50): IA & Insights consome o MESMO motor de DRE do backend
  // (Controladoria) — não recalcula DRE no navegador nem lê alíquota de
  // localStorage. Fonte única da verdade.
  const habilitado = useDominioHabilitado("controladoria");
  const [stats, setStats] = useState<FinanceiroStats>({
    receitaMes: 0, despesaMes: 0, receitaMesAnterior: 0, despesaMesAnterior: 0,
    lucroOperacional: 0, lucroOperacionalAnterior: 0, margemLiquida: 0, margemLiquidaAnterior: 0, fluxoCaixa: 0,
  });
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    setLoading(true);
    setErro(false);
    const agora = new Date();
    const ant = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);
    // GATE IA & INSIGHTS (§19) — falha de rede/permissão no DRE oficial não pode
    // virar "receita zero" silenciosamente (o mês pode até ter dado zero de
    // verdade, mas isso o backend já devolve como 200 com valores 0 — um catch
    // aqui só acontece em erro real, e precisa ficar visível como erro).
    Promise.all([
      controladoriaMotorService.dre(agora.getFullYear(), agora.getMonth() + 1, "competencia", tenantId),
      controladoriaMotorService.dre(ant.getFullYear(), ant.getMonth() + 1, "competencia", tenantId),
      controladoriaMotorService.fluxoCaixa(agora.getFullYear(), agora.getMonth() + 1, tenantId),
    ]).then(([dre, dreAnt, fluxo]) => {
      setStats({
        receitaMes: dre?.receitaBruta ?? 0,
        despesaMes: (dre?.custos ?? 0) + (dre?.despesas ?? 0) + (dre?.deducoes ?? 0),
        receitaMesAnterior: dreAnt?.receitaBruta ?? 0,
        despesaMesAnterior: (dreAnt?.custos ?? 0) + (dreAnt?.despesas ?? 0) + (dreAnt?.deducoes ?? 0),
        lucroOperacional: dre?.resultadoOperacional ?? 0,
        lucroOperacionalAnterior: dreAnt?.resultadoOperacional ?? 0,
        margemLiquida: dre?.margemLiquida ?? 0,
        margemLiquidaAnterior: dreAnt?.margemLiquida ?? 0,
        fluxoCaixa: fluxo ? fluxo.entradas - fluxo.saidas : (dre?.resultadoOperacional ?? 0),
      });
    }).catch(() => setErro(true)).finally(() => setLoading(false));
  }, [tenantId]);

  const analise: Analise = useMemo(() => (habilitado ? analisarFinanceiro(stats) : ANALISE_VAZIA), [stats, habilitado]);

  return { stats: habilitado ? stats : STATS_FINANCEIRO_VAZIAS, analise, loading: habilitado && loading, erro: habilitado && erro, habilitado };
}

/* ══════════════════════════ COMERCIAL ══════════════════════════════════════ */

export function useComercialInsights(tenantId: string | undefined, isMaster: boolean, tenants: TenantRef[]) {
  const habilitado = useDominioHabilitado("financeiro");
  const { receitas: receitasAuto, loading: loadingAuto, erro: erroAuto } = useReceitasAutomaticas(tenantId, isMaster, tenants);
  const [cidadesInativas, setCidadesInativas] = useState<City[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    setLoading(true);
    setErro(false);
    listarCidades({ tenantId, status: "INATIVA" }).then(setCidadesInativas).catch(() => setErro(true)).finally(() => setLoading(false));
  }, [tenantId]);

  const stats: ComercialStats = useMemo(() => {
    const porTenant = new Map<string, { atual: number; anterior: number }>();
    receitasAuto.forEach((r) => {
      const atual = porTenant.get(r.tenantId) ?? { atual: 0, anterior: 0 };
      if (noMes(r.data, 0)) atual.atual += r.valor;
      if (noMes(r.data, 1)) atual.anterior += r.valor;
      porTenant.set(r.tenantId, atual);
    });
    const franquias = Array.from(porTenant.entries()).map(([tId, v]) => ({
      tenantId: tId,
      nome: nomeTenant(tId, isMaster, tenants),
      receitaMes: v.atual,
      receitaMesAnterior: v.anterior,
      variacaoPct: v.anterior > 0 ? ((v.atual - v.anterior) / v.anterior) * 100 : 0,
    }));
    return {
      franquias,
      cidadesInativas: cidadesInativas.map((c) => ({ label: `${c.name}/${c.state}`, value: 1 })),
    };
  }, [receitasAuto, cidadesInativas, isMaster, tenants]);

  const analise: Analise = useMemo(() => (habilitado ? analisarComercial(stats) : ANALISE_VAZIA), [stats, habilitado]);

  return { stats: habilitado ? stats : STATS_COMERCIAL_VAZIAS, analise, loading: habilitado && (loading || loadingAuto), erro: habilitado && (erro || erroAuto), habilitado };
}

/* ══════════════════════════ MOTORISTAS ═════════════════════════════════════ */

// GATE IA & INSIGHTS v2 (§1/§2/§11) — total/ativos/inativos, documentação
// vencendo, melhores avaliações e maior cancelamento eram todos derivados de
// `GET /motoristas?limit=500` + `GET /corridas?limit=500` no navegador — uma
// franquia com mais de 500 motoristas ou mais de 500 corridas recentes tinha
// TODOS esses números incorretos (inclusive o "total" de motoristas exibido).
// Agora vêm prontos de `/motoristas/stats` e `/corridas/motoristas-ranking`
// (agregação SQL, sem cap de linhas).
export function useMotoristasInsights(tenantId: string | undefined) {
  const habilitado = useDominioHabilitado("motoristas");
  const [stats, setStats] = useState<MotoristasStats>({
    total: 0, ativos: 0, inativos: 0, documentacaoVencendo: [], melhoresAvaliacoes: [], maiorCancelamento: [],
  });
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    setLoading(true);
    setErro(false);
    Promise.all([
      estatisticasMotoristas(tenantId),
      motoristasRanking(tenantId),
    ]).then(([motStats, ranking]) => {
      setStats({
        total: motStats.total, ativos: motStats.ativos, inativos: motStats.inativos ?? 0,
        documentacaoVencendo: motStats.documentacaoVencendo ?? [],
        melhoresAvaliacoes: motStats.melhoresAvaliacoes ?? [],
        maiorCancelamento: ranking,
      });
    }).catch(() => setErro(true)).finally(() => setLoading(false));
  }, [tenantId]);

  const analise: Analise = useMemo(() => (habilitado ? analisarMotoristas(stats) : ANALISE_VAZIA), [stats, habilitado]);

  return { stats: habilitado ? stats : STATS_MOTORISTAS_VAZIAS, analise, loading: habilitado && loading, erro: habilitado && erro, habilitado };
}

/* ══════════════════════════ PASSAGEIROS ════════════════════════════════════ */

// GATE IA & INSIGHTS v2 (§1/§2/§11) — todos os números desta tela vinham de
// `GET /passageiros?limit=500` + `GET /corridas?limit=500` reduzidos no
// navegador; numa franquia grande até a TAXA DE RETENÇÃO era calculada sobre
// uma fração da base real, não o total. Agora vem de `/passageiros/stats`
// (agregação SQL) + `demandaPorHora` de `/corridas/stats` (mesma agregação
// por hora já usada em Insights Operacionais — "horário preferencial do
// passageiro" e "horário de pico da operação" são o mesmo dado, uma fonte só).
export function usePassageirosInsights(tenantId: string | undefined) {
  const habilitado = useDominioHabilitado("passageiros");
  const [stats, setStats] = useState<PassageirosStats>({
    total: 0, ativos: 0, inativos: 0, novos: 0, recorrentes: 0, taxaRetencao: 0,
    concentracaoPorCidade: [], horariosPreferenciais: [],
  });
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    setLoading(true);
    setErro(false);
    Promise.all([
      estatisticasPassageiros(tenantId),
      estatisticasCorridas(tenantId),
    ]).then(([paxStats, corrStats]) => {
      setStats({
        total: paxStats.total, ativos: paxStats.ativos, inativos: paxStats.inativos,
        novos: paxStats.novos ?? 0, recorrentes: paxStats.recorrentes ?? 0, taxaRetencao: paxStats.taxaRetencao ?? 0,
        concentracaoPorCidade: paxStats.concentracaoPorCidade ?? [],
        // "Preferenciais" = os horários com mais corridas, não os 6 primeiros do
        // dia — demandaPorHora vem ordenado cronologicamente (0h→23h) do
        // backend, então reordena por volume antes de cortar o top 6.
        horariosPreferenciais: [...(corrStats.demandaPorHora ?? [])].sort((a, b) => b.value - a.value).slice(0, 6),
      });
    }).catch(() => setErro(true)).finally(() => setLoading(false));
  }, [tenantId]);

  const analise: Analise = useMemo(() => (habilitado ? analisarPassageiros(stats) : ANALISE_VAZIA), [stats, habilitado]);

  return { stats: habilitado ? stats : STATS_PASSAGEIROS_VAZIAS, analise, loading: habilitado && loading, erro: habilitado && erro, habilitado };
}

/* ══════════════════════════ JURÍDICO ═══════════════════════════════════════ */

export function useJuridicoInsights(tenantId: string | undefined, isMaster: boolean, tenants: TenantRef[]) {
  const habilitado = useDominioHabilitado("juridico-contratos");
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [licencas, setLicencas] = useState<Licenca[]>([]);
  const [autorizacoes, setAutorizacoes] = useState<Autorizacao[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    setLoading(true);
    setErro(false);
    Promise.all([
      contratosService.list(tenantId),
      licencasService.list(tenantId),
      autorizacoesService.list(tenantId),
    ]).then(([c, l, a]) => { setContratos(c); setLicencas(l); setAutorizacoes(a); }).catch(() => setErro(true)).finally(() => setLoading(false));
  }, [tenantId]);

  const stats: JuridicoStats = useMemo(() => {
    const pendencias: JuridicoPendencia[] = [];
    contratos.forEach((c) => {
      const status = calcularStatusVencimento(c.dataFinal);
      if (status === "VENCENDO" || status === "VENCIDO") pendencias.push({ origem: "Contrato", titulo: c.titulo, vencimento: c.dataFinal, status, tenantNome: nomeTenant(c.tenantId, isMaster, tenants) });
    });
    licencas.forEach((l) => {
      const status = calcularStatusVencimento(l.dataValidade);
      if (status === "VENCENDO" || status === "VENCIDO") pendencias.push({ origem: "Licença", titulo: l.nome, vencimento: l.dataValidade, status, tenantNome: nomeTenant(l.tenantId, isMaster, tenants) });
    });
    autorizacoes.forEach((a) => {
      const status = calcularStatusVencimento(a.validade);
      if (status === "VENCENDO" || status === "VENCIDO") pendencias.push({ origem: "Autorização", titulo: a.nome, vencimento: a.validade, status, tenantNome: nomeTenant(a.tenantId, isMaster, tenants) });
    });
    pendencias.sort((a, b) => new Date(a.vencimento).getTime() - new Date(b.vencimento).getTime());

    const licencasAtivas = licencas.filter((l) => calcularStatusVencimento(l.dataValidade) === "ATIVO").length;
    const licencasVencendo = licencas.filter((l) => calcularStatusVencimento(l.dataValidade) === "VENCENDO").length;
    const contratosVencendo = contratos.filter((c) => calcularStatusVencimento(c.dataFinal) === "VENCENDO").length;

    let franquiasIrregulares: Serie[] = [];
    if (isMaster && !tenantId) {
      const porTenant = new Map<string, number>();
      pendencias.filter((p) => p.status === "VENCIDO").forEach((p) => {
        porTenant.set(p.tenantNome ?? "Franquia", (porTenant.get(p.tenantNome ?? "Franquia") ?? 0) + 1);
      });
      franquiasIrregulares = Array.from(porTenant.entries()).map(([label, value]) => ({ label, value }));
    }

    return { licencasAtivas, licencasVencendo, contratosVencendo, pendencias, franquiasIrregulares };
  }, [contratos, licencas, autorizacoes, isMaster, tenantId, tenants]);

  const analise: Analise = useMemo(() => (habilitado ? analisarJuridico(stats) : ANALISE_VAZIA), [stats, habilitado]);

  return { stats: habilitado ? stats : STATS_JURIDICO_VAZIAS, analise, loading: habilitado && loading, erro: habilitado && erro, habilitado };
}
