import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Car, Users, MapPin, Building2, Clock, DollarSign, TrendingUp, TrendingDown, Plus, BarChart3, ServerCog,
  Wallet, AlertTriangle,
  UserPlus, Handshake, Megaphone, Star, Percent, CarFront,
  Route, AreaChart, Table as TableIcon,
} from "lucide-react";
import RedeVisaoBar, { HOLDING_SLUG } from "../../../components/RedeVisaoBar";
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
import { PERIODOS, PeriodoFiltro } from "../../../services/mapa-calor.service";
import { CATEGORIA_LABEL } from "../../central-operacional-live/components/types";
import { BarDatum } from "../../financeiro/components/MiniBarChart";
import { fmtBRL, fmtDate } from "../../../lib/utils";
import { PageHeader, SectionCard, StatCardGrande, SeletorPeriodo } from "../components/shared";
import { FilterBar, FilterField } from "../../../components/ui/filter-bar";
import MapaOperacional from "../components/MapaOperacional";
import { MetricTrendCard, TabelaSeries, TimeSeriesPanel, RankBarChart } from "../components/TrendChart";
import CategoriaBreakdown from "../components/CategoriaBreakdown";
import RankingFranquias from "../components/RankingFranquias";
import { AlertasInteligentes, AtividadesRecentes } from "../components/FeedCorporativo";
import ResumoFinanceiroCards from "../components/ResumoFinanceiro";
import { useCarregamento } from "../../../hooks/useCarregamento";
import ProntidaoAppCard from "../../../components/ProntidaoAppCard";
import { useAuth } from "../../../contexts/AuthContext";

const Carregando: React.FC = () => <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>;

const DashboardCorporativo: React.FC = () => {
  const navigate = useNavigate();
  const podeVer = useVisibilidadeModulos();
  const rede = useRedeVisao();
  const { user } = useAuth();
  // Admin da franquia vê o que falta para o app atender a cidade dele (RN-036).
  const mostraProntidao = !rede.isMaster && !!rede.tenantId && ["TENANT_ADMIN", "FRANCHISEE"].includes(String(user?.role ?? ""));

  // Ao abrir o Dashboard, a Matriz sempre começa na TechDriver Holding, que é a
  // visão da rede inteira (ver RedeVisaoBar) — só na montagem, pra não brigar
  // com uma troca manual no seletor depois.
  React.useEffect(() => {
    if (rede.isMaster && rede.franquiaId) rede.setFranquiaId("");
  }, [rede.isMaster]); // eslint-disable-line react-hooks/exhaustive-deps
  // A Holding só consolida os indicadores da rede — não conta como franquia.
  const franquias = React.useMemo(() => rede.tenants.filter((t) => t.slug !== HOLDING_SLUG), [rede.tenants]);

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
  const [evolucaoVisao, setEvolucaoVisao] = useState<"GRAFICO" | "TABELA">("GRAFICO");

  const [corridasGranularidade, setCorridasGranularidade] = useState<GranularidadeCorridas>("DIA");
  const [corridasGranDados, setCorridasGranDados] = useState<BarDatum[]>([]);

  const [receitaGranularidade, setReceitaGranularidade] = useState<GranularidadeReceita | "FRANQUIA">("DIARIA");
  const [receitaGranDados, setReceitaGranDados] = useState<BarDatum[]>([]);

  const [categorias, setCategorias] = useState<BarDatum[]>([]);
  // Período próprio da seção "Categorias Mais Utilizadas" — arranca sincronizado
  // com o filtro global (igual à "Evolução da Rede"), mas o seletor no cabeçalho
  // da seção pode sobrepor sem mexer no resto da página.
  const [categoriasPeriodo, setCategoriasPeriodo] = useState<PeriodoEvolucao>("7D");

  const [rankingModo, setRankingModo] = useState<ModoRanking>("RECEITA");
  const [ranking, setRanking] = useState<FranquiaRanking[]>([]);

  const [alertas, setAlertas] = useState<AlertaInteligente[]>([]);
  const [atividades, setAtividades] = useState<AtividadeRecente[]>([]);
  // Filtro de período das Atividades Recentes — padrão "Últimos 7 Dias" pra não
  // ficar extensa; Personalizado libera os dois campos de data abaixo (mesmo
  // padrão de PERIODOS do Mapa de Calor).
  const [atividadesPeriodo, setAtividadesPeriodo] = useState<PeriodoFiltro>("Últimos 7 Dias");
  const [atividadesDataInicial, setAtividadesDataInicial] = useState("");
  const [atividadesDataFinal, setAtividadesDataFinal] = useState("");
  const [resumoFinanceiro, setResumoFinanceiro] = useState<ResumoFinanceiroData | null>(null);

  const [franchiseeStats, setFranchiseeStats] = useState<FranchiseeStats | null>(null);
  const [royalties, setRoyalties] = useState<FranchiseeRoyalty[]>([]);

  const [filtroPeriodo, setFiltroPeriodo] = useState<PeriodoEvolucao>("7D");
  const [filtroCidade, setFiltroCidade] = useState("TODAS");
  const [filtroCategoria, setFiltroCategoria] = useState<VeiculoCategoria | "TODAS">("TODAS");
  const [filtroModelo, setFiltroModelo] = useState<"TODOS" | "PROPRIA" | "FRANQUIA" | "WHITE_LABEL">("TODOS");

  // Evolução e Categorias têm período próprio, mas voltam a acompanhar o filtro
  // global sempre que ele muda — ajuste feito no render (padrão "ajustar estado
  // quando uma prop muda" da doc do React), sem effect + render extra.
  const [filtroPeriodoAplicado, setFiltroPeriodoAplicado] = useState(filtroPeriodo);
  if (filtroPeriodoAplicado !== filtroPeriodo) {
    setFiltroPeriodoAplicado(filtroPeriodo);
    setEvolucaoPeriodo(filtroPeriodo);
    setCategoriasPeriodo(filtroPeriodo);
  }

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

  useCarregamento(() => {
    setCrescimento(null);
    return getCrescimentoRede(rede.tenantId).then(setCrescimento).catch(() => setCrescimento(null));
  }, [rede.tenantId]);

  const { loading: loadingEvolucao } = useCarregamento(() => {
    return getEvolucaoRede(rede.tenantId, evolucaoPeriodo).then(setEvolucao).catch(() => setEvolucao(null));
  }, [rede.tenantId, rede.isMaster, evolucaoPeriodo]);

  const { loading: loadingCorridasGran } = useCarregamento(() => {
    return getCorridasPorGranularidade(rede.tenantId, corridasGranularidade).then(setCorridasGranDados);
  }, [rede.tenantId, corridasGranularidade]);

  const { loading: loadingReceitaGran } = useCarregamento(() => {
    if (receitaGranularidade === "FRANQUIA") { setReceitaGranDados([]); return; }
    return getReceitaPorGranularidade(rede.tenantId, receitaGranularidade).then(setReceitaGranDados);
  }, [rede.tenantId, receitaGranularidade]);

  const { loading: loadingCategorias } = useCarregamento(() => {
    return getCategoriasMaisUtilizadas(rede.tenantId, {
      periodo: categoriasPeriodo,
      // Cidade/Modelo só existem na barra de filtros da visão Matriz; na visão
      // de franquia ficam nos defaults ("TODAS"/"TODOS") e o serviço os descarta.
      cidade: filtroCidade,
      modelo: filtroModelo,
    }).then(setCategorias);
  }, [rede.tenantId, categoriasPeriodo, filtroCidade, filtroModelo]);

  const { loading: loadingRanking } = useCarregamento(() => {
    if (!rede.isMaster) { setRanking([]); return; }
    return getRankingFranquias(rankingModo).then(setRanking);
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
    // Personalizado só dispara a busca quando as duas datas foram escolhidas —
    // igual ao Mapa de Calor, pra não bater no backend com um intervalo pela metade.
    if (atividadesPeriodo === "Personalizado" && (!atividadesDataInicial || !atividadesDataFinal)) return;
    let cancelado = false;
    getAtividadesRecentes(rede.tenantId, atividadesPeriodo, atividadesDataInicial, atividadesDataFinal)
      .then((lista) => { if (!cancelado) setAtividades(lista); })
      .catch(() => { if (!cancelado) setAtividades([]); });
    return () => { cancelado = true; };
  }, [rede.tenantId, rede.isMaster, atividadesPeriodo, atividadesDataInicial, atividadesDataFinal]);

  useEffect(() => {
    getResumoFinanceiro(rede.tenantId).then(setResumoFinanceiro).catch(() => setResumoFinanceiro(null));
  }, [rede.tenantId]);

  // Painel exclusivo da franquia — dados do próprio tenant (dashboard financeiro do
  // portal do franqueado + histórico de royalty), não faz sentido/não é buscado na visão Matriz.
  const { loading: loadingFranquia } = useCarregamento((ativo) => {
    if (rede.isMaster || !rede.tenantId) return;
    return Promise.all([
      getDashboardFranqueado(rede.tenantId),
      listarRoyalties(rede.tenantId),
    ]).then(([stats, roy]) => {
      if (!ativo()) return;
      setFranchiseeStats(stats);
      setRoyalties(roy);
    }).catch(() => {
      if (ativo()) { setFranchiseeStats(null); setRoyalties([]); }
    });
  }, [rede.tenantId, rede.isMaster]);

  const receitaPorFranquiaDados = dados?.receitaPorFranquia ?? [];
  // "Categorias Mais Utilizadas" reflete a categoria de SERVIÇO da corrida
  // (service_categories — Etapa 10). Período (seletor próprio da seção), Cidade e
  // Modelo Operacional (barra global) são aplicados no backend. O filtro de
  // categoria de VEÍCULO da barra global NÃO se aplica — categoria de serviço ≠
  // categoria de veículo, não há correspondência 1:1.

  const cidadesOpcoes = useMemo(
    () => Array.from(new Set(franquias.map((t) => t.city).filter((c): c is string => !!c))).sort(),
    [franquias]
  );
  const tenantTypePorId = useMemo(() => new Map(rede.tenants.map((t) => [t.id, t.tenantType])), [rede.tenants]);

  // Séries da "Evolução da Rede". Cada card nomeia a própria métrica — a cor é
  // reforço visual (a mesma usada nos StatCards da mesma entidade), nunca o único
  // portador da identidade. Na visão de franquia, "Corridas" continua vindo da
  // granularidade selecionada no card de Corridas, como antes.
  const seriesEvolucao = useMemo(() => {
    if (!evolucao) return [];
    return rede.isMaster
      ? [
          { titulo: "Motoristas", icone: <Car size={15} />, cor: "#3C82FF", data: evolucao.motoristas },
          { titulo: "Passageiros", icone: <Users size={15} />, cor: "#A855F7", data: evolucao.passageiros },
          { titulo: "Cidades", icone: <MapPin size={15} />, cor: "#00C896", data: evolucao.cidades },
          { titulo: "Franquias", icone: <Building2 size={15} />, cor: "#F59E0B", data: evolucao.franquias },
        ]
      : [
          { titulo: "Motoristas", icone: <Car size={15} />, cor: "#3C82FF", data: evolucao.motoristas },
          { titulo: "Passageiros", icone: <Users size={15} />, cor: "#A855F7", data: evolucao.passageiros },
          { titulo: "Corridas", icone: <Route size={15} />, cor: "#00C896", data: corridasGranDados },
        ];
  }, [evolucao, rede.isMaster, corridasGranDados]);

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

      {mostraProntidao && (
        <ProntidaoAppCard tenantId={rede.tenantId!} contexto="franquia" onIr={(rota) => navigate(rota)} ocultarQuandoPronto />
      )}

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

      {(() => {
        const filtroAtivo = filtroPeriodo !== "7D" || filtroCidade !== "TODAS" || filtroCategoria !== "TODAS" || filtroModelo !== "TODOS";
        const limparFiltros = () => { setFiltroPeriodo("7D"); setFiltroCidade("TODAS"); setFiltroCategoria("TODAS"); setFiltroModelo("TODOS"); };
        return (
          <FilterBar columns={rede.isMaster ? 4 : 2} active={filtroAtivo} onClear={limparFiltros} accent="#3C82FF">
            <FilterField label="Período" icon={<Clock size={13} />}>
              <select value={filtroPeriodo} onChange={(e) => setFiltroPeriodo(e.target.value as PeriodoEvolucao)}>
                <option value="7D">7 dias</option>
                <option value="30D">30 dias</option>
                <option value="90D">90 dias</option>
                <option value="12M">12 meses</option>
              </select>
            </FilterField>
            {rede.isMaster && (
              <FilterField label="Cidade" icon={<MapPin size={13} />}>
                <select value={filtroCidade} onChange={(e) => setFiltroCidade(e.target.value)}>
                  <option value="TODAS">Todas</option>
                  {cidadesOpcoes.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </FilterField>
            )}
            <FilterField label="Categoria" icon={<Car size={13} />}>
              <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value as VeiculoCategoria | "TODAS")}>
                <option value="TODAS">Todas</option>
                {(Object.keys(CATEGORIA_LABEL) as VeiculoCategoria[]).map((c) => <option key={c} value={c}>{CATEGORIA_LABEL[c]}</option>)}
              </select>
            </FilterField>
            {rede.isMaster && (
              <FilterField label="Modelo Operacional" icon={<Building2 size={13} />}>
                <select value={filtroModelo} onChange={(e) => setFiltroModelo(e.target.value as typeof filtroModelo)}>
                  <option value="TODOS">Todos</option>
                  <option value="PROPRIA">Própria</option>
                  <option value="FRANQUIA">Franquia</option>
                  <option value="WHITE_LABEL">White Label</option>
                </select>
              </FilterField>
            )}
          </FilterBar>
        );
      })()}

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
          <StatCardGrande icon={<Building2 size={16} />} label="Franquias Ativas" value={rede.tenantsLoading ? "—" : franquias.filter((t) => t.status === "ATIVO").length} sub={`${franquias.length} no total`} accent="#F59E0B" helpKey="dashboard_corporativo.franquias_ativas" />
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
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <SeletorPeriodo opcoes={[{ value: "7D", label: "7 dias" }, { value: "30D", label: "30 dias" }, { value: "90D", label: "90 dias" }, { value: "12M", label: "12 meses" }]} valor={evolucaoPeriodo} onChange={(v) => setEvolucaoPeriodo(v as PeriodoEvolucao)} />
            <div className="flex overflow-hidden rounded-lg border border-neutral-700">
              {([{ v: "GRAFICO", icon: <AreaChart size={13} />, label: "Gráfico" }, { v: "TABELA", icon: <TableIcon size={13} />, label: "Tabela" }] as const).map((o) => (
                <button
                  key={o.v}
                  onClick={() => setEvolucaoVisao(o.v)}
                  title={`Ver como ${o.label.toLowerCase()}`}
                  aria-pressed={evolucaoVisao === o.v}
                  className={`inline-flex items-center justify-center px-2 py-1.5 text-xs font-semibold transition ${evolucaoVisao === o.v ? "bg-[#0055FF] text-white" : "bg-neutral-800 text-neutral-400 hover:bg-neutral-700 hover:text-neutral-200"}`}
                >
                  {o.icon}
                </button>
              ))}
            </div>
          </div>
        }
      >
        {loadingEvolucao || (!rede.isMaster && loadingCorridasGran) ? <Carregando /> : !evolucao ? <Carregando /> : evolucaoVisao === "TABELA" ? (
          <TabelaSeries series={seriesEvolucao} />
        ) : (
          <div className={`grid gap-3 ${rede.isMaster ? "sm:grid-cols-2" : "md:grid-cols-3"}`}>
            {seriesEvolucao.map((s) => (
              <MetricTrendCard key={s.titulo} titulo={s.titulo} icone={s.icone} cor={s.cor} data={s.data} altura={rede.isMaster ? 160 : 140} />
            ))}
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
          {loadingCorridasGran ? <Carregando /> : <TimeSeriesPanel data={corridasGranDados} color="#3C82FF" formatValue={(v) => v.toLocaleString("pt-BR")} rotuloMedia="Média" />}
        </SectionCard>

        <SectionCard
          title="Receita"
          helpKey="dashboard_corporativo.receita"
          collapsible
          defaultOpen
          actions={<SeletorPeriodo opcoes={[{ value: "DIARIA", label: "Diária" }, { value: "SEMANAL", label: "Semanal" }, { value: "MENSAL", label: "Mensal" }, ...(rede.isMaster ? [{ value: "FRANQUIA", label: "Por Franquia" }] : [])]} valor={receitaGranularidade} onChange={(v) => setReceitaGranularidade(v as GranularidadeReceita | "FRANQUIA")} />}
        >
          {receitaGranularidade === "FRANQUIA"
            ? (loadingPrincipal ? <Carregando /> : <RankBarChart data={receitaPorFranquiaDados} color="#22C55E" formatValue={fmtBRL} />)
            : (loadingReceitaGran ? <Carregando /> : <TimeSeriesPanel data={receitaGranDados} color="#22C55E" formatValue={fmtBRL} rotuloMedia="Média" />)}
        </SectionCard>
      </div>

      <SectionCard
        title="Categorias Mais Utilizadas"
        description="Participação de cada categoria de serviço no volume total de corridas do período."
        actions={<SeletorPeriodo opcoes={[{ value: "7D", label: "7 dias" }, { value: "30D", label: "30 dias" }, { value: "90D", label: "90 dias" }, { value: "12M", label: "12 meses" }]} valor={categoriasPeriodo} onChange={(v) => setCategoriasPeriodo(v as PeriodoEvolucao)} />}
      >
        {loadingCategorias ? <Carregando /> : <CategoriaBreakdown data={categorias} />}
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
            <RankingFranquias
              dados={rankingFiltrado}
              modo={rankingModo}
              onAbrir={(tenantId) => navigate(`/franquias/${tenantId}`)}
            />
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
        <AlertasInteligentes alertas={alertas} />
      </SectionCard>

      {/* Atividades Recentes */}
      <SectionCard
        title="Atividades Recentes"
        description="Linha do tempo dos últimos eventos reais da rede."
        actions={<SeletorPeriodo opcoes={PERIODOS.map((p) => ({ value: p, label: p }))} valor={atividadesPeriodo} onChange={(v) => setAtividadesPeriodo(v as PeriodoFiltro)} />}
      >
        {atividadesPeriodo === "Personalizado" && (
          <div className="mb-3 flex flex-wrap items-end gap-3 border-b border-neutral-800 pb-3">
            <label className="flex flex-col gap-1 text-xs text-neutral-400">
              Data inicial
              <input
                type="date"
                value={atividadesDataInicial}
                onChange={(e) => setAtividadesDataInicial(e.target.value)}
                className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1.5 text-sm text-white focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-neutral-400">
              Data final
              <input
                type="date"
                value={atividadesDataFinal}
                onChange={(e) => setAtividadesDataFinal(e.target.value)}
                className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1.5 text-sm text-white focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </label>
            {(!atividadesDataInicial || !atividadesDataFinal) && (
              <span className="text-xs text-neutral-500">Escolha as duas datas para aplicar o filtro.</span>
            )}
          </div>
        )}
        <AtividadesRecentes atividades={atividades} />
      </SectionCard>

      {/* Resumo Financeiro */}
      <SectionCard title="Resumo Financeiro">
        <ResumoFinanceiroCards dados={resumoFinanceiro} />
      </SectionCard>
    </div>
  );
};

export default DashboardCorporativo;
