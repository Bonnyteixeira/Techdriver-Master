import { useEffect, useMemo, useState } from "react";
import { listarCorridas, estatisticasCorridas, Corrida } from "../../../services/corridas.service";
import { listarMotoristas, Motorista } from "../../../services/motoristas.service";
import { listarPassageiros, Passageiro } from "../../../services/passageiros.service";
import { listarVeiculos } from "../../../services/veiculos.service";
import { listarCidades, City } from "../../../services/cities.service";
import {
  despesasService, receitasManuaisService, configuracoesControladoriaService, Despesa, ReceitaManual,
} from "../../../services/controladoria-mock.service";
import { useReceitasAutomaticas } from "../../controladoria/hooks";
import { calcularDRE, somaDespesasValidas } from "../../controladoria/calc";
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

/* ══════════════════════════ OPERACIONAL ═══════════════════════════════════ */

export function useOperacionalInsights(tenantId: string | undefined) {
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [statsBase, setStatsBase] = useState({ total: 0, finalizadas: 0, canceladas: 0, receitaTotal: 0 });
  const [categoriasFrota, setCategoriasFrota] = useState<Serie[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarCorridas({ tenantId, limit: 500 }),
      estatisticasCorridas(tenantId),
      listarVeiculos({ tenantId, limit: 300 }),
    ]).then(([corrRes, stats, veicRes]) => {
      setCorridas(corrRes.data);
      setStatsBase({ total: stats.total, finalizadas: stats.finalizadas, canceladas: stats.canceladas, receitaTotal: stats.receitaTotal });
      setCategoriasFrota(contarPor(veicRes.data, (v) => v.categoria));
    }).finally(() => setLoading(false));
  }, [tenantId]);

  const stats: OperacionalStats = useMemo(() => {
    const taxaCancelamento = statsBase.total > 0 ? (statsBase.canceladas / statsBase.total) * 100 : 0;

    const porEndereco = contarPor(corridas.filter((c) => c.origemEndereco), (c) => c.origemEndereco);
    const porHora = contarPor(corridas, (c) => String(new Date(c.createdAt).getHours()));
    const porDiaMapa = new Map<string, number>();
    const hoje = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(hoje); d.setDate(hoje.getDate() - i);
      porDiaMapa.set(d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), 0);
    }
    corridas.forEach((c) => {
      const label = new Date(c.createdAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
      if (porDiaMapa.has(label)) porDiaMapa.set(label, (porDiaMapa.get(label) ?? 0) + 1);
    });

    const aceites = corridas.filter((c) => c.aceitoAt);
    const tempoMedioAceiteMin = aceites.length > 0
      ? aceites.reduce((s, c) => s + (new Date(c.aceitoAt!).getTime() - new Date(c.createdAt).getTime()), 0) / aceites.length / 60000
      : null;

    return {
      totalCorridas: statsBase.total,
      finalizadas: statsBase.finalizadas,
      canceladas: statsBase.canceladas,
      taxaCancelamento,
      receitaTotal: statsBase.receitaTotal,
      enderecoTopo: porEndereco[0] ?? null,
      horaPico: porHora[0] ? { label: porHora[0].label, value: porHora[0].value } : null,
      tempoMedioAceiteMin,
      demandaPorHora: porHora,
      demandaPorEndereco: porEndereco.slice(0, 8),
      corridasPorDia: Array.from(porDiaMapa.entries()).map(([label, value]) => ({ label, value })),
      demandaPorCategoriaFrota: categoriasFrota,
    };
  }, [corridas, statsBase, categoriasFrota]);

  const analise: Analise = useMemo(() => analisarOperacional(stats), [stats]);

  return { stats, analise, loading };
}

/* ══════════════════════════ FINANCEIRO ═════════════════════════════════════ */

export function useFinanceiroInsights(tenantId: string | undefined, isMaster: boolean, tenants: TenantRef[]) {
  const { receitas: receitasAuto, despesas: despesasAuto, loading: loadingAuto } = useReceitasAutomaticas(tenantId, isMaster, tenants);
  const [receitasManuais, setReceitasManuais] = useState<ReceitaManual[]>([]);
  const [despesasManuais, setDespesasManuais] = useState<Despesa[]>([]);
  const [aliquota, setAliquota] = useState(8);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      receitasManuaisService.list(tenantId),
      despesasService.list(tenantId),
      configuracoesControladoriaService.get(),
    ]).then(([rm, dm, cfg]) => { setReceitasManuais(rm); setDespesasManuais(dm); setAliquota(cfg.aliquotaPadrao); }).finally(() => setLoading(false));
  }, [tenantId]);

  const stats: FinanceiroStats = useMemo(() => {
    const receitaDoMes = (offset: number) =>
      receitasAuto.filter((r) => noMes(r.data, offset)).reduce((s, r) => s + r.valor, 0)
      + receitasManuais.filter((r) => noMes(r.data, offset)).reduce((s, r) => s + r.valor, 0);

    const despesaDoMes = (offset: number) =>
      somaDespesasValidas(despesasManuais.filter((d) => noMes(`${d.competencia}-01`, offset)))
      + despesasAuto.filter((d) => noMes(d.data, offset)).reduce((s, d) => s + d.valor, 0);

    const receitaMes = receitaDoMes(0);
    const despesaMes = despesaDoMes(0);
    const receitaMesAnterior = receitaDoMes(1);
    const despesaMesAnterior = despesaDoMes(1);

    const dre = calcularDRE(receitaMes, aliquota, despesaMes);
    const dreAnterior = calcularDRE(receitaMesAnterior, aliquota, despesaMesAnterior);

    return {
      receitaMes, despesaMes, receitaMesAnterior, despesaMesAnterior,
      lucroOperacional: dre.lucroOperacional,
      lucroOperacionalAnterior: dreAnterior.lucroOperacional,
      margemLiquida: dre.margemLiquida,
      margemLiquidaAnterior: dreAnterior.margemLiquida,
      fluxoCaixa: receitaMes - despesaMes,
    };
  }, [receitasAuto, despesasAuto, receitasManuais, despesasManuais, aliquota]);

  const analise: Analise = useMemo(() => analisarFinanceiro(stats), [stats]);

  return { stats, analise, loading: loading || loadingAuto };
}

/* ══════════════════════════ COMERCIAL ══════════════════════════════════════ */

export function useComercialInsights(tenantId: string | undefined, isMaster: boolean, tenants: TenantRef[]) {
  const { receitas: receitasAuto, loading: loadingAuto } = useReceitasAutomaticas(tenantId, isMaster, tenants);
  const [cidadesInativas, setCidadesInativas] = useState<City[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    listarCidades({ tenantId, status: "INATIVA" }).then(setCidadesInativas).catch(() => setCidadesInativas([])).finally(() => setLoading(false));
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

  const analise: Analise = useMemo(() => analisarComercial(stats), [stats]);

  return { stats, analise, loading: loading || loadingAuto };
}

/* ══════════════════════════ MOTORISTAS ═════════════════════════════════════ */

export function useMotoristasInsights(tenantId: string | undefined) {
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarMotoristas({ tenantId, limit: 500 }),
      listarCorridas({ tenantId, limit: 500 }),
    ]).then(([motRes, corrRes]) => { setMotoristas(motRes.data); setCorridas(corrRes.data); }).finally(() => setLoading(false));
  }, [tenantId]);

  const stats: MotoristasStats = useMemo(() => {
    const ativos = motoristas.filter((m) => m.status === "ATIVO").length;
    const inativos = motoristas.filter((m) => m.status === "INATIVO").length;

    const documentacaoVencendo = motoristas
      .filter((m) => calcularStatusVencimento(m.cnhExpiry) !== "ATIVO")
      .map((m) => ({ nome: m.name, detalhe: m.cnhExpiry ? `CNH vence em ${new Date(m.cnhExpiry).toLocaleDateString("pt-BR")}` : "CNH sem data cadastrada" }));

    const melhoresAvaliacoes = [...motoristas]
      .filter((m) => m.rating > 0)
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 5)
      .map((m) => ({ nome: m.name, rating: m.rating }));

    const porMotorista = new Map<string, { total: number; canceladas: number }>();
    corridas.forEach((c) => {
      if (!c.motoristaId) return;
      const atual = porMotorista.get(c.motoristaId) ?? { total: 0, canceladas: 0 };
      atual.total += 1;
      if (c.cancelamentoMotivo === "MOTORISTA_CANCELOU") atual.canceladas += 1;
      porMotorista.set(c.motoristaId, atual);
    });
    const maiorCancelamento = Array.from(porMotorista.entries())
      .filter(([, v]) => v.total >= 3)
      .map(([motoristaId, v]) => ({
        nome: motoristas.find((m) => m.id === motoristaId)?.name ?? "Motorista",
        taxa: (v.canceladas / v.total) * 100,
      }))
      .sort((a, b) => b.taxa - a.taxa)
      .slice(0, 5);

    return { total: motoristas.length, ativos, inativos, documentacaoVencendo, melhoresAvaliacoes, maiorCancelamento };
  }, [motoristas, corridas]);

  const analise: Analise = useMemo(() => analisarMotoristas(stats), [stats]);

  return { stats, analise, loading };
}

/* ══════════════════════════ PASSAGEIROS ════════════════════════════════════ */

export function usePassageirosInsights(tenantId: string | undefined) {
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarPassageiros({ tenantId, limit: 500 }),
      listarCorridas({ tenantId, limit: 500 }),
    ]).then(([paxRes, corrRes]) => { setPassageiros(paxRes.data); setCorridas(corrRes.data); }).finally(() => setLoading(false));
  }, [tenantId]);

  const stats: PassageirosStats = useMemo(() => {
    const ativos = passageiros.filter((p) => p.status === "ATIVO").length;
    const inativos = passageiros.filter((p) => p.status === "INATIVO").length;
    const novos = passageiros.filter((p) => noMes(p.createdAt, 0)).length;
    const recorrentes = passageiros.filter((p) => p.totalRides > 1).length;
    const taxaRetencao = passageiros.length > 0 ? (recorrentes / passageiros.length) * 100 : 0;

    const concentracaoPorCidade = contarPor(passageiros.filter((p) => p.city), (p) => p.city as string).slice(0, 6);
    const horariosPreferenciais = contarPor(corridas, (c) => String(new Date(c.createdAt).getHours())).slice(0, 6);

    return { total: passageiros.length, ativos, inativos, novos, recorrentes, taxaRetencao, concentracaoPorCidade, horariosPreferenciais };
  }, [passageiros, corridas]);

  const analise: Analise = useMemo(() => analisarPassageiros(stats), [stats]);

  return { stats, analise, loading };
}

/* ══════════════════════════ JURÍDICO ═══════════════════════════════════════ */

export function useJuridicoInsights(tenantId: string | undefined, isMaster: boolean, tenants: TenantRef[]) {
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [licencas, setLicencas] = useState<Licenca[]>([]);
  const [autorizacoes, setAutorizacoes] = useState<Autorizacao[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      contratosService.list(tenantId),
      licencasService.list(tenantId),
      autorizacoesService.list(tenantId),
    ]).then(([c, l, a]) => { setContratos(c); setLicencas(l); setAutorizacoes(a); }).finally(() => setLoading(false));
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

  const analise: Analise = useMemo(() => analisarJuridico(stats), [stats]);

  return { stats, analise, loading };
}
