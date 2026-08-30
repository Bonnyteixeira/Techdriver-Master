import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Car, Users, MapPin, Building2, Clock, DollarSign, TrendingUp, TrendingDown, Plus, BarChart3, ServerCog,
  Receipt, Wallet, AlertTriangle, Bell, ShieldAlert, CreditCard,
  UserPlus, Handshake, Megaphone, FileSignature, Rocket, Landmark, Star, Percent, CarFront,
} from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { useVisibilidadeModulos } from "../../../hooks/useVisibilidadeModulos";
import { useVisiblePolling } from "../../../hooks/useVisiblePolling";
import { estatisticasMotoristas, MotoristasStats } from "../../../services/motoristas.service";
import { estatisticasCidades, CidadesStats } from "../../../services/cities.service";
import { estatisticasCorridas, CorridasStats } from "../../../services/corridas.service";
import { VeiculoCategoria } from "../../../services/veiculos.service";
import {
  getExecutivo, ExecutivoData,
  getEvolucaoRede, EvolucaoRedeData, PeriodoEvolucao,
  getCorridasPorGranularidade, GranularidadeCorridas,
  getReceitaPorGranularidade, GranularidadeReceita,
  getCategoriasMaisUtilizadas, getRankingFranquias, FranquiaRanking, ModoRanking,
  getCrescimentoRede, CrescimentoRedeData,
  getAlertasInteligentes, AlertaInteligente,
  getAtividadesRecentes, AtividadeRecente,
  getResumoFinanceiro, ResumoFinanceiroData,
} from "../../../services/dashboard-corporativo.service";
import { getDashboardFranqueado, FranchiseeStats, listarRoyalties, FranchiseeRoyalty } from "../../../services/franchisees.service";
import { CATEGORIA_LABEL } from "../../central-operacional-live/components/types";
import MiniBarChart, { BarDatum } from "../../financeiro/components/MiniBarChart";
import { fmtBRL, fmtDate, fmtDateTime } from "../../../lib/utils";
import { PageHeader, SectionCard, StatCardGrande, SeletorPeriodo } from "../components/shared";
import MapaOperacional from "../components/MapaOperacional";

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

const ALERTA_ICONE: Record<AlertaInteligente["tipo"], React.ReactNode> = {
  CRITICO: <ShieldAlert size={16} className="text-red-400" />,
  ALTO: <AlertTriangle size={16} className="text-orange-400" />,
  MEDIO: <Bell size={16} className="text-amber-400" />,
};
const ALERTA_ESTILO: Record<AlertaInteligente["tipo"], string> = {
  CRITICO: "border-red-800/40 bg-red-500/10",
  ALTO: "border-orange-800/40 bg-orange-500/10",
  MEDIO: "border-amber-800/40 bg-amber-500/10",
};
const ATIVIDADE_ICONE: Record<string, React.ReactNode> = {
  MOTORISTA: <Car size={15} className="text-sky-400" />,
  CIDADE: <MapPin size={15} className="text-emerald-400" />,
  FRANQUIA: <Building2 size={15} className="text-[#3C82FF]" />,
  CONTRATO: <FileSignature size={15} className="text-purple-400" />,
  CAMPANHA: <Megaphone size={15} className="text-amber-400" />,
  INTEGRACAO: <ServerCog size={15} className="text-neutral-400" />,
};

const DashboardCorporativo: React.FC = () => {
  const navigate = useNavigate();
  const podeVer = useVisibilidadeModulos();
  const rede = useRedeVisao();

  const [loadingPrincipal, setLoadingPrincipal] = useState(true);
  const [dados, setDados] = useState<ExecutivoData | null>(null);
  const [motStats, setMotStats] = useState<MotoristasStats | null>(null);
  const [cidStats, setCidStats] = useState<CidadesStats | null>(null);
  const [corridasStats, setCorridasStats] = useState<CorridasStats | null>(null);
  // §10 — quais fontes falharam na ÚLTIMA tentativa de carga. Um valor exibido
  // que veio de uma fonte com falha é dado potencialmente desatualizado — o
  // painel sinaliza isso em vez de mostrar silenciosamente "R$ 0" ou um número
  // velho como se fosse fresco.
  const [fontesComFalha, setFontesComFalha] = useState<Set<string>>(new Set());
  const runIdRef = React.useRef(0);

  const [crescimento, setCrescimento] = useState<CrescimentoRedeData | null>(null);

  const [evolucaoPeriodo, setEvolucaoPeriodo] = useState<PeriodoEvolucao>("7D");
  const [evolucao, setEvolucao] = useState<EvolucaoRedeData | null>(null);
  const [loadingEvolucao, setLoadingEvolucao] = useState(true);

  const [corridasGranularidade, setCorridasGranularidade] = useState<GranularidadeCorridas>("DIA");
  const [corridasGranDados, setCorridasGranDados] = useState<BarDatum[]>([]);
  const [loadingCorridasGran, setLoadingCorridasGran] = useState(true);

  const [receitaGranularidade, setReceitaGranularidade] = useState<GranularidadeReceita | "FRANQUIA">("DIARIA");
  const [receitaGranDados, setReceitaGranDados] = useState<BarDatum[]>([]);
  const [loadingReceitaGran, setLoadingReceitaGran] = useState(true);

  const [categorias, setCategorias] = useState<BarDatum[]>([]);
  const [loadingCategorias, setLoadingCategorias] = useState(true);

  const [rankingModo, setRankingModo] = useState<ModoRanking>("RECEITA");
  const [ranking, setRanking] = useState<FranquiaRanking[]>([]);
  const [loadingRanking, setLoadingRanking] = useState(true);

  const [alertas, setAlertas] = useState<AlertaInteligente[]>([]);
  const [atividades, setAtividades] = useState<AtividadeRecente[]>([]);
  const [resumoFinanceiro, setResumoFinanceiro] = useState<ResumoFinanceiroData | null>(null);

  const [franchiseeStats, setFranchiseeStats] = useState<FranchiseeStats | null>(null);
  const [royalties, setRoyalties] = useState<FranchiseeRoyalty[]>([]);
  const [loadingFranquia, setLoadingFranquia] = useState(true);

  const [filtroPeriodo, setFiltroPeriodo] = useState<PeriodoEvolucao>("7D");
  const [filtroCidade, setFiltroCidade] = useState("TODAS");
  const [filtroCategoria, setFiltroCategoria] = useState<VeiculoCategoria | "TODAS">("TODAS");
  const [filtroModelo, setFiltroModelo] = useState<"TODOS" | "PROPRIA" | "FRANQUIA" | "WHITE_LABEL">("TODOS");

  useEffect(() => { setEvolucaoPeriodo(filtroPeriodo); }, [filtroPeriodo]);

  // Etapa 8 — cada indicador carrega e degrada isolado (allSettled). §4 — só
  // faz polling com a aba visível. §10 — marca a fonte como "com falha" em vez
  // de mascarar o erro. `runId` descarta respostas lentas de uma carga anterior
  // (ex.: usuário trocou de franquia no meio da requisição).
  const carregarPrincipal = React.useCallback(() => {
    const runId = ++runIdRef.current;
    const vivo = () => runId === runIdRef.current;
    const carregarUm = <T,>(nome: string, req: Promise<T>, set: (v: T) => void) =>
      req.then((v) => {
        if (!vivo()) return;
        set(v);
        setFontesComFalha((prev) => { if (!prev.has(nome)) return prev; const n = new Set(prev); n.delete(nome); return n; });
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error(`[DashboardCorporativo] Falha ao carregar "${nome}":`, err);
        if (vivo()) setFontesComFalha((prev) => { const n = new Set(prev); n.add(nome); return n; });
      });
    Promise.allSettled([
      carregarUm('Indicadores executivos', getExecutivo(rede.tenantId), setDados),
      carregarUm('Motoristas', estatisticasMotoristas(rede.tenantId), setMotStats),
      carregarUm('Cidades', estatisticasCidades(rede.tenantId), setCidStats),
      carregarUm('Corridas', estatisticasCorridas(rede.tenantId), setCorridasStats),
    ]).finally(() => { if (vivo()) setLoadingPrincipal(false); });
  }, [rede.tenantId, rede.isMaster]);

  useVisiblePolling(carregarPrincipal, 30000, [carregarPrincipal]);

  useEffect(() => {
    setCrescimento(null);
    getCrescimentoRede(rede.tenantId).then(setCrescimento).catch(() => setCrescimento(null));
  }, [rede.tenantId]);

  useEffect(() => {
    setLoadingEvolucao(true);
    getEvolucaoRede(rede.tenantId, evolucaoPeriodo).then(setEvolucao).catch(() => setEvolucao(null)).finally(() => setLoadingEvolucao(false));
  }, [rede.tenantId, rede.isMaster, evolucaoPeriodo]);

  useEffect(() => {
    setLoadingCorridasGran(true);
    getCorridasPorGranularidade(rede.tenantId, corridasGranularidade).then(setCorridasGranDados).finally(() => setLoadingCorridasGran(false));
  }, [rede.tenantId, corridasGranularidade]);

  useEffect(() => {
    if (receitaGranularidade === "FRANQUIA") { setReceitaGranDados([]); setLoadingReceitaGran(false); return; }
    setLoadingReceitaGran(true);
    getReceitaPorGranularidade(rede.tenantId, receitaGranularidade).then(setReceitaGranDados).finally(() => setLoadingReceitaGran(false));
  }, [rede.tenantId, receitaGranularidade]);

  useEffect(() => {
    setLoadingCategorias(true);
    getCategoriasMaisUtilizadas(rede.tenantId).then(setCategorias).finally(() => setLoadingCategorias(false));
  }, [rede.tenantId]);

  useEffect(() => {
    if (!rede.isMaster) { setRanking([]); setLoadingRanking(false); return; }
    setLoadingRanking(true);
    getRankingFranquias(rankingModo).then(setRanking).finally(() => setLoadingRanking(false));
  }, [rede.isMaster, rankingModo]);

  // Etapa 17 — Alertas e Atividades vêm 100% do backend (dashboard-corporativo.service:
  // getAlertas/getAtividades, cálculo real sobre o banco). Removida a mescla de
  // status de integração / campanhas que vinha do localStorage do navegador
  // (plataforma-integracoes-mock.service). Sem dado fictício aqui.
  useEffect(() => {
    let cancelado = false;
    getAlertasInteligentes(rede.tenantId)
      .then((lista) => { if (!cancelado) setAlertas(lista); })
      .catch(() => { if (!cancelado) setAlertas([]); });
    return () => { cancelado = true; };
  }, [rede.tenantId, rede.isMaster]);

  useEffect(() => {
    let cancelado = false;
    getAtividadesRecentes(rede.tenantId)
      .then((lista) => { if (!cancelado) setAtividades(lista); })
      .catch(() => { if (!cancelado) setAtividades([]); });
    return () => { cancelado = true; };
  }, [rede.tenantId, rede.isMaster]);

  useEffect(() => {
    getResumoFinanceiro(rede.tenantId).then(setResumoFinanceiro).catch(() => setResumoFinanceiro(null));
  }, [rede.tenantId]);

  // Painel exclusivo da franquia — dados do próprio tenant (dashboard financeiro do
  // portal do franqueado + histórico de royalty), não faz sentido/não é buscado na visão Matriz.
  useEffect(() => {
    if (rede.isMaster || !rede.tenantId) { setLoadingFranquia(false); return; }
    let cancelado = false;
    setLoadingFranquia(true);
    Promise.all([
      getDashboardFranqueado(rede.tenantId),
      listarRoyalties(rede.tenantId),
    ]).then(([stats, roy]) => {
      if (cancelado) return;
      setFranchiseeStats(stats);
      setRoyalties(roy);
    }).catch(() => {
      if (!cancelado) { setFranchiseeStats(null); setRoyalties([]); }
    }).finally(() => { if (!cancelado) setLoadingFranquia(false); });
    return () => { cancelado = true; };
  }, [rede.tenantId, rede.isMaster]);

  const receitaPorFranquiaDados = dados?.receitaPorFranquia ?? [];
  // O gráfico "Categorias Mais Utilizadas" agora reflete a categoria de SERVIÇO
  // da corrida (service_categories — Etapa 10), que não tem correspondência 1:1
  // com o filtro de categoria de VEÍCULO da barra de filtros; por isso o gráfico
  // mostra sempre o ranking completo das categorias de serviço reais.
  const categoriasFiltradas = categorias;

  const cidadesOpcoes = useMemo(
    () => Array.from(new Set(rede.tenants.map((t) => t.city).filter((c): c is string => !!c))).sort(),
    [rede.tenants]
  );
  const tenantTypePorId = useMemo(() => new Map(rede.tenants.map((t) => [t.id, t.tenantType])), [rede.tenants]);

  const rankingFiltrado = useMemo(() => ranking.filter((f) => {
    if (filtroCidade !== "TODAS" && f.cidade !== filtroCidade) return false;
    if (filtroModelo !== "TODOS" && tenantTypePorId.get(f.tenantId) !== filtroModelo) return false;
    return true;
  }), [ranking, filtroCidade, filtroModelo, tenantTypePorId]);

  return (
    <div className="space-y-4 text-white">
      <PageHeader
        title="Dashboard Corporativo"
        subtitle="Centro de comando executivo da rede TechDriver — visão estratégica, operacional e financeira em tempo real."
      />

      <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 print:hidden">
        {podeVer({ masterOnly: true }) && (
          <button onClick={() => navigate("/franquias/novo")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#0047DD] bg-[#0055FF] px-3 py-1.5 text-xs font-semibold text-white shadow-[0_0_10px_#3C82FFAA] transition-all duration-200"><Plus size={13} /> Nova Franquia</button>
        )}
        {!rede.isMaster && podeVer({ moduleId: "motoristas" }) && (
          <button onClick={() => navigate("/motoristas/novo")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-300 transition-all duration-200 hover:border-[#0047DD] hover:bg-[#0055FF] hover:text-white"><UserPlus size={13} /> Novo Motorista</button>
        )}
        {!rede.isMaster && podeVer({ moduleId: "veiculos" }) && (
          <button onClick={() => navigate("/veiculos/novo")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-300 transition-all duration-200 hover:border-[#0047DD] hover:bg-[#0055FF] hover:text-white"><CarFront size={13} /> Novo Veículo</button>
        )}
        {podeVer({ moduleId: "recursos-humanos" }) && (
          <button onClick={() => navigate("/recursos-humanos/funcionarios/novo")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-300 transition-all duration-200 hover:border-[#0047DD] hover:bg-[#0055FF] hover:text-white"><UserPlus size={13} /> Novo Funcionário</button>
        )}
        {podeVer({ moduleId: "marketing-promocoes" }) && (
          <button onClick={() => navigate("/cupons/campanhas")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-300 transition-all duration-200 hover:border-[#0047DD] hover:bg-[#0055FF] hover:text-white"><Megaphone size={13} /> Nova Campanha</button>
        )}
        {podeVer({ moduleId: "marketplace" }) && (
          <button onClick={() => navigate("/marketplace/parceiros")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-300 transition-all duration-200 hover:border-[#0047DD] hover:bg-[#0055FF] hover:text-white"><Handshake size={13} /> Novo Parceiro</button>
        )}
        {podeVer({ moduleId: "analytics" }) && (
          <button onClick={() => navigate("/analytics")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-300 transition-all duration-200 hover:border-[#0047DD] hover:bg-[#0055FF] hover:text-white"><BarChart3 size={13} /> Abrir Analytics</button>
        )}
        {podeVer({ masterOnly: true }) && (
          <button onClick={() => navigate("/plataforma-integracoes")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-300 transition-all duration-200 hover:border-[#0047DD] hover:bg-[#0055FF] hover:text-white"><ServerCog size={13} /> Plataforma & Integrações</button>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-neutral-800 bg-neutral-900 p-3 print:hidden">
        <div className="shrink-0 space-y-2.5">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Período</label>
          <select value={filtroPeriodo} onChange={(e) => setFiltroPeriodo(e.target.value as PeriodoEvolucao)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-0.5 text-xs text-white outline-none focus:border-blue-500">
            <option value="7D">7 dias</option>
            <option value="30D">30 dias</option>
            <option value="90D">90 dias</option>
            <option value="12M">12 meses</option>
          </select>
        </div>
        {rede.isMaster && (
          <div className="shrink-0 space-y-2.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Cidade</label>
            <select value={filtroCidade} onChange={(e) => setFiltroCidade(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-0.5 text-xs text-white outline-none focus:border-blue-500">
              <option value="TODAS">Todas</option>
              {cidadesOpcoes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        )}
        <div className="shrink-0 space-y-2.5">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Categoria</label>
          <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value as VeiculoCategoria | "TODAS")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-0.5 text-xs text-white outline-none focus:border-blue-500">
            <option value="TODAS">Todas</option>
            {(Object.keys(CATEGORIA_LABEL) as VeiculoCategoria[]).map((c) => <option key={c} value={c}>{CATEGORIA_LABEL[c]}</option>)}
          </select>
        </div>
        {rede.isMaster && (
          <div className="shrink-0 space-y-2.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Modelo Operacional</label>
            <select value={filtroModelo} onChange={(e) => setFiltroModelo(e.target.value as typeof filtroModelo)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-0.5 text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              <option value="PROPRIA">Própria</option>
              <option value="FRANQUIA">Franquia</option>
              <option value="WHITE_LABEL">White Label</option>
            </select>
          </div>
        )}
      </div>

      <RedeVisaoBar />

      {fontesComFalha.size > 0 && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-800/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          <span>
            Não foi possível atualizar: <strong>{Array.from(fontesComFalha).join(", ")}</strong>.
            Os valores dessas seções podem estar desatualizados — não são zeros reais. A próxima
            atualização automática tentará novamente.
          </span>
        </div>
      )}

      {/* Cards Estratégicos */}
      <div className={`grid grid-cols-2 gap-2.5 ${rede.isMaster ? "md:grid-cols-4" : "md:grid-cols-3"}`}>
        <StatCardGrande icon={<Car size={16} />} label="Motoristas Ativos" value={!dados ? "—" : dados.motoristasAtivos} sub={!dados ? undefined : `${dados.motoristasOnline} online agora`} accent="#0055FF" helpKey="dashboard_corporativo.motoristas_ativos" />
        <StatCardGrande icon={<Users size={16} />} label="Passageiros Ativos" value={!dados ? "—" : dados.passageirosAtivos} accent="#A855F7" helpKey="dashboard_corporativo.passageiros_ativos" />
        {rede.isMaster ? (
          <StatCardGrande icon={<MapPin size={16} />} label="Cidades Operando" value={!cidStats ? "—" : cidStats.ativas} sub={!cidStats ? undefined : `${cidStats.total} cadastradas`} accent="#00C896" />
        ) : (
          <StatCardGrande
            icon={<Star size={16} />} label="Avaliação Média" accent="#FBBF24"
            value={loadingFranquia ? "—" : franchiseeStats?.avaliacaoMedia != null ? franchiseeStats.avaliacaoMedia.toFixed(1) : "Sem avaliações"}
            sub="média das avaliações dos motoristas"
          />
        )}
        {rede.isMaster && (
          <StatCardGrande icon={<Building2 size={16} />} label="Franquias Ativas" value={rede.tenantsLoading ? "—" : rede.tenants.filter((t) => t.status === "ATIVO").length} sub={`${rede.tenants.length} no total`} accent="#F59E0B" helpKey="dashboard_corporativo.franquias_ativas" />
        )}
      </div>

      {/* Cards Operacionais */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <StatCardGrande
          icon={<Clock size={16} />} label="Motoristas Pendentes" value={!motStats ? "—" : motStats.pendentes} accent="#F59E0B"
          actions={<button onClick={() => navigate("/motoristas/aprovacoes")} className="text-xs font-semibold text-[#3C82FF] hover:underline">Analisar Cadastros →</button>}
        />
        <StatCardGrande
          icon={<Car size={16} />} label="Corridas Hoje" value={!dados ? "—" : dados.corridasHoje}
          sub={!dados ? undefined : `${corridasStats?.emAndamento ?? 0} em andamento agora`} accent="#0055FF"
        />
        <StatCardGrande icon={<DollarSign size={16} />} label="Faturamento Mensal" value={!dados ? "—" : fmtBRL(dados.receitaBruta)} accent="#22C55E" />
        <StatCardGrande
          icon={crescimento && crescimento.percentual != null && crescimento.percentual < 0 ? <TrendingDown size={16} /> : <TrendingUp size={16} />}
          label={rede.isMaster ? "Crescimento da Rede" : "Crescimento da Franquia"} value={crescimento?.percentual != null ? `${crescimento.percentual >= 0 ? "+" : ""}${crescimento.percentual.toFixed(1)}%` : "—"}
          sub="vs. mês anterior" trend={crescimento?.percentual != null ? { value: crescimento.percentual, positivo: crescimento.percentual >= 0 } : null}
          accent={crescimento?.percentual != null && crescimento.percentual < 0 ? "#EF4444" : "#22C55E"}
        />
      </div>

      {/* Gráficos Executivos */}
      <SectionCard
        title={rede.isMaster ? "Evolução da Rede" : "Evolução da Franquia"}
        description={rede.isMaster ? "Crescimento cumulativo de motoristas, passageiros, franquias e cidades." : "Crescimento cumulativo de motoristas, passageiros e corridas da sua franquia."}
        collapsible
        defaultOpen
        actions={<SeletorPeriodo opcoes={[{ value: "7D", label: "7 dias" }, { value: "30D", label: "30 dias" }, { value: "90D", label: "90 dias" }, { value: "12M", label: "12 meses" }]} valor={evolucaoPeriodo} onChange={(v) => setEvolucaoPeriodo(v as PeriodoEvolucao)} />}
      >
        {loadingEvolucao ? <Carregando /> : !evolucao ? <Carregando /> : (
          <div className={`grid gap-4 ${rede.isMaster ? "xl:grid-cols-2" : "md:grid-cols-3"}`}>
            <div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Motoristas</p><MiniBarChart data={evolucao.motoristas} formatValue={(v) => `${v}`} /></div>
            <div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Passageiros</p><MiniBarChart data={evolucao.passageiros} formatValue={(v) => `${v}`} /></div>
            {rede.isMaster ? (
              <div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Cidades</p><MiniBarChart data={evolucao.cidades} formatValue={(v) => `${v}`} /></div>
            ) : (
              <div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Corridas</p>{loadingCorridasGran ? <Carregando /> : <MiniBarChart data={corridasGranDados} formatValue={(v) => `${v}`} />}</div>
            )}
            {rede.isMaster && <div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Franquias</p><MiniBarChart data={evolucao.franquias} formatValue={(v) => `${v}`} /></div>}
          </div>
        )}
      </SectionCard>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard
          title="Corridas"
          helpKey="dashboard_corporativo.corridas"
          collapsible
          defaultOpen
          actions={<SeletorPeriodo opcoes={[{ value: "HORA", label: "Por Hora" }, { value: "DIA", label: "Por Dia" }, { value: "SEMANA", label: "Por Semana" }, { value: "MES", label: "Por Mês" }]} valor={corridasGranularidade} onChange={(v) => setCorridasGranularidade(v as GranularidadeCorridas)} />}
        >
          {loadingCorridasGran ? <Carregando /> : <MiniBarChart data={corridasGranDados} formatValue={(v) => `${v}`} />}
        </SectionCard>

        <SectionCard
          title="Receita"
          helpKey="dashboard_corporativo.receita"
          collapsible
          defaultOpen
          actions={<SeletorPeriodo opcoes={[{ value: "DIARIA", label: "Diária" }, { value: "SEMANAL", label: "Semanal" }, { value: "MENSAL", label: "Mensal" }, ...(rede.isMaster ? [{ value: "FRANQUIA", label: "Por Franquia" }] : [])]} valor={receitaGranularidade} onChange={(v) => setReceitaGranularidade(v as GranularidadeReceita | "FRANQUIA")} />}
        >
          {receitaGranularidade === "FRANQUIA"
            ? (loadingPrincipal ? <Carregando /> : <MiniBarChart data={receitaPorFranquiaDados} />)
            : (loadingReceitaGran ? <Carregando /> : <MiniBarChart data={receitaGranDados} />)}
        </SectionCard>
      </div>

      <SectionCard title="Categorias Mais Utilizadas">
        {loadingCategorias ? <Carregando /> : <MiniBarChart data={categoriasFiltradas} formatValue={(v) => `${v} corridas`} />}
      </SectionCard>

      {/* Mapa Operacional */}
      <MapaOperacional />

      {/* Ranking de Franquias */}
      {rede.isMaster ? (
        <SectionCard
          title="Ranking de Franquias"
          description="Posição, cidade, corridas, motoristas e receita de cada unidade da rede."
          actions={<SeletorPeriodo opcoes={[{ value: "RECEITA", label: "Maior Receita" }, { value: "CRESCIMENTO", label: "Maior Crescimento" }, { value: "CORRIDAS", label: "Maior Nº Corridas" }, { value: "MOTORISTAS", label: "Maior Nº Motoristas" }]} valor={rankingModo} onChange={(v) => setRankingModo(v as ModoRanking)} />}
        >
          {loadingRanking ? <Carregando /> : (
            <div className="overflow-x-auto rounded-lg border border-neutral-800">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-neutral-800 bg-neutral-950 text-xs uppercase tracking-[0.1em] text-neutral-400">
                  <tr>
                    <th className="px-4 py-2.5">#</th>
                    <th className="px-4 py-2.5">Franquia</th>
                    <th className="px-4 py-2.5">Cidade</th>
                    <th className="px-4 py-2.5 text-right">Corridas</th>
                    <th className="px-4 py-2.5 text-right">Motoristas</th>
                    <th className="px-4 py-2.5 text-right">Receita</th>
                    {rankingModo === "CRESCIMENTO" && <th className="px-4 py-2.5 text-right">Crescimento</th>}
                  </tr>
                </thead>
                <tbody>
                  {rankingFiltrado.length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-8 text-center text-neutral-500">Nenhuma franquia encontrada para o filtro selecionado.</td></tr>
                  ) : rankingFiltrado.map((f, idx) => (
                    <tr key={f.tenantId} className="border-b border-neutral-800 transition hover:bg-neutral-800/40">
                      <td className="px-4 py-2.5 text-neutral-500">{idx + 1}º</td>
                      <td className="px-4 py-2.5 font-semibold text-white">{f.nome}</td>
                      <td className="px-4 py-2.5 text-neutral-400">{f.cidade ?? "—"}</td>
                      <td className="px-4 py-2.5 text-right text-neutral-300">{f.corridas.toLocaleString("pt-BR")}</td>
                      <td className="px-4 py-2.5 text-right text-neutral-300">{f.motoristas.toLocaleString("pt-BR")}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-emerald-400">{fmtBRL(f.receita)}</td>
                      {rankingModo === "CRESCIMENTO" && <td className="px-4 py-2.5 text-right font-semibold text-white">{f.crescimento != null ? `${f.crescimento >= 0 ? "+" : ""}${f.crescimento.toFixed(1)}%` : "—"}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      ) : (
        <SectionCard
          title="Minha Franquia — Desempenho & Contrato"
          description="Indicadores consolidados da sua operação e a situação atual do seu contrato de royalties."
        >
          {loadingFranquia ? <Carregando /> : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                <StatCardGrande icon={<DollarSign size={18} />} label="Faturamento Total" value={franchiseeStats ? fmtBRL(franchiseeStats.faturamento) : "—"} accent="#22C55E" />
                <StatCardGrande icon={<Wallet size={18} />} label="Faturamento Hoje" value={franchiseeStats ? fmtBRL(franchiseeStats.faturamentoHoje) : "—"} accent="#3C82FF" />
                <StatCardGrande icon={<Car size={18} />} label="Corridas Totais" value={franchiseeStats ? franchiseeStats.totalCorridas.toLocaleString("pt-BR") : "—"} accent="#0055FF" />
                <StatCardGrande icon={<Clock size={18} />} label="Corridas Hoje" value={franchiseeStats ? franchiseeStats.corridasHoje.toLocaleString("pt-BR") : "—"} accent="#F59E0B" />
                <StatCardGrande icon={<Percent size={18} />} label="Royalty Estimado" value={franchiseeStats ? fmtBRL(franchiseeStats.royaltyEstimado) : "—"} sub="sobre o faturamento do mês corrente" accent="#A855F7" />
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Contrato de Royalty</p>
                {royalties.length === 0 ? (
                  <p className="rounded-lg border border-neutral-800 bg-neutral-950 px-4 py-6 text-center text-sm text-neutral-500">Nenhum contrato de royalty configurado para esta franquia.</p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-neutral-800">
                    <table className="min-w-full text-left text-sm">
                      <thead className="border-b border-neutral-800 bg-neutral-950 text-xs uppercase tracking-[0.1em] text-neutral-400">
                        <tr>
                          <th className="px-4 py-2.5">Tipo</th>
                          <th className="px-4 py-2.5 text-right">Percentual / Valor Fixo</th>
                          <th className="px-4 py-2.5 text-right">Mensalidade</th>
                          <th className="px-4 py-2.5">Vigência</th>
                          <th className="px-4 py-2.5">Renovação</th>
                          <th className="px-4 py-2.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {royalties.map((r) => (
                          <tr key={r.id} className="border-b border-neutral-800 transition last:border-0 hover:bg-neutral-800/40">
                            <td className="px-4 py-2.5 font-semibold text-white">{r.royaltyType}</td>
                            <td className="px-4 py-2.5 text-right text-neutral-300">
                              {r.royaltyType === "FIXED"
                                ? (r.fixedAmount != null ? fmtBRL(r.fixedAmount) : "—")
                                : (r.percentual != null ? `${r.percentual}%` : "—")}
                            </td>
                            <td className="px-4 py-2.5 text-right text-neutral-300">{r.monthlyFee != null ? fmtBRL(r.monthlyFee) : "—"}</td>
                            <td className="px-4 py-2.5 text-neutral-400">
                              {r.startDate ? fmtDate(r.startDate) : "—"}{r.renewalDate ? ` até ${fmtDate(r.renewalDate)}` : ""}
                            </td>
                            <td className="px-4 py-2.5 text-neutral-400">{r.autoRenew ? "Automática" : "Manual"}</td>
                            <td className="px-4 py-2.5 text-right">
                              <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${r.active ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-neutral-700 bg-neutral-800 text-neutral-400"}`}>
                                {r.active ? "Ativo" : "Inativo"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </SectionCard>
      )}

      {/* Alertas Inteligentes */}
      <SectionCard title="Alertas Inteligentes" description="Sinais operacionais e financeiros que merecem atenção imediata.">
        {alertas.length === 0 ? (
          <p className="py-6 text-center text-sm text-neutral-500">Nenhum alerta ativo no momento.</p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {alertas.map((a) => (
              <div key={a.id} className={`flex items-start gap-2.5 rounded-lg border p-3 ${ALERTA_ESTILO[a.tipo]}`}>
                {ALERTA_ICONE[a.tipo]}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{a.titulo}</p>
                  <p className="mt-0.5 text-xs text-neutral-300">{a.descricao}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Atividades Recentes */}
      <SectionCard title="Atividades Recentes" description="Linha do tempo dos últimos eventos reais da rede.">
        {atividades.length === 0 ? (
          <p className="py-6 text-center text-sm text-neutral-500">Nenhuma atividade recente encontrada.</p>
        ) : (
          <div className="space-y-2.5">
            {atividades.map((a) => (
              <div key={a.id} className="flex items-center gap-3 rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 py-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-900">{ATIVIDADE_ICONE[a.tipo] ?? <Rocket size={15} className="text-neutral-400" />}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{a.titulo}</p>
                  <p className="truncate text-xs text-neutral-400">{a.descricao}</p>
                </div>
                <span className="shrink-0 text-xs text-neutral-500">{fmtDateTime(a.dataHora)}</span>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Resumo Financeiro */}
      <SectionCard title="Resumo Financeiro">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
          <StatCardGrande icon={<Landmark size={16} />} label="Receita do Mês" value={resumoFinanceiro ? fmtBRL(resumoFinanceiro.receitaMes) : "—"} accent="#22C55E" />
          <StatCardGrande icon={<Receipt size={16} />} label="Receita Ontem" value={resumoFinanceiro ? fmtBRL(resumoFinanceiro.receitaOntem) : "—"} accent="#0055FF" />
          <StatCardGrande icon={<Wallet size={16} />} label="Receita Hoje" value={resumoFinanceiro ? fmtBRL(resumoFinanceiro.receitaHoje) : "—"} accent="#3C82FF" />
          <StatCardGrande icon={<CreditCard size={16} />} label="Ticket Médio" value={resumoFinanceiro ? fmtBRL(resumoFinanceiro.ticketMedio) : "—"} accent="#A855F7" helpKey="dashboard_corporativo.ticket_medio" />
          <StatCardGrande icon={<Car size={16} />} label="Receita por Corrida" value={resumoFinanceiro ? fmtBRL(resumoFinanceiro.receitaPorCorrida) : "—"} accent="#F59E0B" />
        </div>
      </SectionCard>
    </div>
  );
};

export default DashboardCorporativo;
