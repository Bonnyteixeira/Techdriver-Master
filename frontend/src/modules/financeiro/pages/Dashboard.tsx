import React, { useEffect, useMemo, useState } from "react";
import { Banknote, Wallet as WalletIcon, TrendingUp, Landmark, Calendar, Percent, Clock, PiggyBank } from "lucide-react";
import { listarCorridas, estatisticasCorridas, Corrida, CorridasStats } from "../../../services/corridas.service";
import { listarVeiculos, Veiculo, VeiculoCategoria } from "../../../services/veiculos.service";
import { billingPlansService, SubscriptionWithDetails } from "../../../services/billing-plans.service";
import { getFinancialSummary } from "../../../services/franchisees.service";
import { estatisticasCarteiras, listarTransacoesRede, WalletStats } from "../../../services/wallets.service";
import { fmtBRL } from "../../../lib/utils";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { FinanceiroPageHeader, FinanceiroTopNav, SectionCard, StatTile } from "../components/shared";
import { BarDatum } from "../components/MiniBarChart";
import { TimeSeriesPanel, RankBarChart } from "../../dashboard-corporativo/components/TrendChart";
import CategoriaBreakdown from "../../dashboard-corporativo/components/CategoriaBreakdown";

const CATEGORIA_LABEL: Record<VeiculoCategoria, string> = {
  ECONOMICO: "Econômico", CONFORTO: "Executivo", PREMIUM: "Taxi", SUV: "SUV", VAN: "Van", MOTO: "Moto",
};

type Periodo = "Hoje" | "7 Dias" | "30 Dias" | "90 Dias" | "12 Meses";
const PERIODOS: Periodo[] = ["Hoje", "7 Dias", "30 Dias", "90 Dias", "12 Meses"];

// Amostra usada APENAS em desenvolvimento (`npm run dev`) quando ainda não há
// dados financeiros para agregar — permite visualizar os gráficos no painel sem
// seed. Nunca entra em build de produção (`import.meta.env.DEV` é `false` lá).
const AMOSTRA_CATEGORIA_DEV: BarDatum[] = [
  { label: "Econômico", value: 62400 }, { label: "Executivo", value: 41800 },
  { label: "Moto", value: 18900 }, { label: "SUV", value: 14200 },
  { label: "Taxi", value: 8600 }, { label: "Van", value: 3100 },
];
const AMOSTRA_FRANQUIA_DEV: BarDatum[] = [
  { label: "Catanduva", value: 84200 }, { label: "S. J. Rio Preto", value: 71800 },
  { label: "Araraquara", value: 52400 }, { label: "Bauru", value: 39100 },
  { label: "Marília", value: 27600 },
];

/**
 * Série contínua de receita ao longo do tempo — buckets PRÉ-GERADOS em ordem
 * cronológica e preenchidos com zero, para o gráfico de linha/área não ficar
 * torto (a versão antiga só criava um ponto por data com corrida e na ordem em
 * que as corridas apareciam no array).
 */
function receitaPorPeriodo(corridas: Corrida[], periodo: Periodo): BarDatum[] {
  const agora = new Date();
  const soma = (ini: Date, fim: Date) =>
    corridas.reduce((acc, c) => {
      const d = new Date(c.createdAt);
      return d > ini && d <= fim ? acc + (c.valorTotal ?? 0) : acc;
    }, 0);

  if (periodo === "Hoje") {
    const base = new Date(agora); base.setHours(0, 0, 0, 0);
    return Array.from({ length: 6 }).map((_, i) => {
      const ini = new Date(base); ini.setHours(i * 4);
      const fim = new Date(base); fim.setHours(i * 4 + 4);
      return { label: `${String(i * 4).padStart(2, "0")}h`, value: soma(ini, fim) };
    });
  }

  if (periodo === "7 Dias" || periodo === "30 Dias") {
    const dias = periodo === "7 Dias" ? 7 : 30;
    return Array.from({ length: dias }).map((_, i) => {
      const fim = new Date(agora); fim.setHours(0, 0, 0, 0); fim.setDate(fim.getDate() - (dias - 1 - i) + 1);
      const ini = new Date(fim); ini.setDate(ini.getDate() - 1);
      return { label: ini.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), value: soma(ini, fim) };
    });
  }

  if (periodo === "90 Dias") {
    return Array.from({ length: 13 }).map((_, i) => {
      const fim = new Date(agora); fim.setDate(fim.getDate() - (12 - i) * 7);
      const ini = new Date(fim); ini.setDate(ini.getDate() - 7);
      return { label: fim.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), value: soma(ini, fim) };
    });
  }

  // 12 Meses
  return Array.from({ length: 12 }).map((_, i) => {
    const ini = new Date(agora.getFullYear(), agora.getMonth() - (11 - i), 1);
    const fim = new Date(agora.getFullYear(), agora.getMonth() - (11 - i) + 1, 1);
    return { label: ini.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }), value: soma(ini, fim) };
  });
}

const FinanceiroDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [stats, setStats] = useState<CorridasStats | null>(null);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [assinaturas, setAssinaturas] = useState<SubscriptionWithDetails[]>([]);
  const [diariasReceita, setDiariasReceita] = useState(0);
  const [royaltiesRecebidos, setRoyaltiesRecebidos] = useState(0);
  const [walletStats, setWalletStats] = useState<WalletStats | null>(null);
  const [repassesPendentes, setRepassesPendentes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");

  useEffect(() => {
    setLoading(true);
    const tenantId = rede.tenantId;
    Promise.all([
      estatisticasCorridas(tenantId),
      listarCorridas({ tenantId, status: "FINALIZADA", limit: 500 }),
      listarVeiculos({ tenantId, limit: 300 }),
      billingPlansService.listarAssinaturas(tenantId),
      billingPlansService.diariaStats(tenantId),
      estatisticasCarteiras(tenantId),
      listarTransacoesRede({ tenantId, type: "SAQUE", limit: 200 }),
      tenantId
        ? getFinancialSummary(tenantId).then((r) => r.royaltyEstimado as number)
        : rede.tenants.length > 0
          ? Promise.all(rede.tenants.map((t) => getFinancialSummary(t.id).then((r) => r.royaltyEstimado as number).catch(() => 0))).then((v) => v.reduce((s, x) => s + x, 0))
          : Promise.resolve(0),
    ]).then(([st, cData, vData, subs, diariaStats, wStats, saques, royalties]) => {
      setStats(st);
      setCorridas(cData.data);
      setVeiculos(vData.data);
      setAssinaturas(subs);
      setDiariasReceita(diariaStats.totalRecebido);
      setWalletStats(wStats);
      setRepassesPendentes(saques.data.filter((tx) => tx.status === "PENDENTE").length);
      setRoyaltiesRecebidos(royalties);
    }).finally(() => setLoading(false));
  }, [rede.tenantId, rede.tenants]);

  const veiculoPorId = useMemo(() => new Map(veiculos.map((v) => [v.id, v])), [veiculos]);

  const comissoesRecebidas = useMemo(() => corridas.reduce((s, c) => s + (c.comissaoPlataforma ?? 0), 0), [corridas]);
  const mensalidadesRecebidas = useMemo(
    () => assinaturas.filter((a) => a.status === "ATIVO" && a.billingType === "MONTHLY_SUBSCRIPTION").reduce((s, a) => s + Number(a.planoValor), 0),
    [assinaturas]
  );
  const receitaBruta = stats?.receitaTotal ?? 0;
  const receitaLiquida = receitaBruta - comissoesRecebidas - royaltiesRecebidos;

  const graficoPeriodo = useMemo(() => receitaPorPeriodo(corridas, periodo), [corridas, periodo]);

  const graficoCategoria: BarDatum[] = useMemo(() => {
    const somaPorCategoria = new Map<VeiculoCategoria, number>();
    corridas.forEach((c) => {
      const veiculo = c.veiculoId ? veiculoPorId.get(c.veiculoId) : null;
      if (!veiculo) return;
      somaPorCategoria.set(veiculo.categoria, (somaPorCategoria.get(veiculo.categoria) ?? 0) + (c.valorTotal ?? 0));
    });
    return Array.from(somaPorCategoria.entries())
      .map(([categoria, value]) => ({ label: CATEGORIA_LABEL[categoria], value }))
      .sort((a, b) => b.value - a.value);
  }, [corridas, veiculoPorId]);

  const graficoFranquia: BarDatum[] = useMemo(() => {
    if (!rede.isMaster || rede.tenantId) return [];
    const somaPorTenant = new Map<string, number>();
    corridas.forEach((c) => somaPorTenant.set(c.tenantId, (somaPorTenant.get(c.tenantId) ?? 0) + (c.valorTotal ?? 0)));
    return Array.from(somaPorTenant.entries())
      .map(([tenantId, value]) => ({ label: rede.tenants.find((t) => t.id === tenantId)?.name ?? "Franquia", value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [corridas, rede.isMaster, rede.tenantId, rede.tenants]);

  // Fallback de desenvolvimento — POR GRÁFICO, quando os dados reais vêm zerados.
  const DEV = import.meta.env.DEV && !loading;
  const somaSerie = (s: BarDatum[]) => s.reduce((a, d) => a + d.value, 0);
  // O período mantém os rótulos reais de cada filtro (horas para "Hoje", dias,
  // semanas, meses…) e só injeta valores sintéticos — a estrutura de buckets
  // continua correta.
  const periodoView = DEV && somaSerie(graficoPeriodo) === 0
    ? graficoPeriodo.map((d, i) => ({ ...d, value: Math.round(9000 + 6500 * Math.sin(i * 0.85 + 1) + i * 620) }))
    : graficoPeriodo;
  const categoriaView = DEV && somaSerie(graficoCategoria) === 0 ? AMOSTRA_CATEGORIA_DEV : graficoCategoria;
  const franquiaView = DEV && somaSerie(graficoFranquia) === 0 ? AMOSTRA_FRANQUIA_DEV : graficoFranquia;
  useEffect(() => {
    // eslint-disable-next-line no-console
    if (DEV && (somaSerie(graficoPeriodo) === 0 || somaSerie(graficoCategoria) === 0)) {
      console.info("[financeiro] Gráfico(s) sem dados reais — exibindo amostra de desenvolvimento.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [DEV, graficoPeriodo, graficoCategoria]);

  return (
    <div className="space-y-4 p-6 text-white">
      <FinanceiroPageHeader title="Dashboard Financeiro" subtitle="Visão executiva da saúde financeira da rede TechDriver." />
      <FinanceiroTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Banknote size={18} />} label="Receita Bruta" value={loading ? "—" : fmtBRL(receitaBruta)} accent="#00C896" helpKey="financeiro.receita_bruta" />
        <StatTile icon={<TrendingUp size={18} />} label="Receita Líquida" value={loading ? "—" : fmtBRL(receitaLiquida)} accent="#3C82FF" helpKey="financeiro.receita_liquida" />
        <StatTile icon={<Landmark size={18} />} label="Royalties Recebidos" value={loading ? "—" : fmtBRL(royaltiesRecebidos)} accent="#A855F7" />
        <StatTile icon={<Calendar size={18} />} label="Mensalidades Recebidas" value={loading ? "—" : fmtBRL(mensalidadesRecebidas)} accent="#F59E0B" />
        <StatTile icon={<Clock size={18} />} label="Diárias Recebidas" value={loading ? "—" : fmtBRL(diariasReceita)} accent="#38BDF8" />
        <StatTile icon={<Percent size={18} />} label="Comissões Recebidas" value={loading ? "—" : fmtBRL(comissoesRecebidas)} accent="#00C896" helpKey="financeiro.comissoes" />
        <StatTile icon={<WalletIcon size={18} />} label="Repasses Pendentes" value={loading ? "—" : repassesPendentes} accent="#EF4444" />
        <StatTile icon={<PiggyBank size={18} />} label="Saldo Atual" value={loading ? "—" : fmtBRL(walletStats?.saldoLiquido ?? 0)} accent="#00C896" helpKey="financeiro.saldo_atual" />
      </div>

      <SectionCard
        title="Receita por Período"
        accent
        actions={
          <select
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value as Periodo)}
            className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-white outline-none transition focus:border-[#0055FF]"
          >
            {PERIODOS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        }
      >
        {loading
          ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
          : <TimeSeriesPanel data={periodoView} color="#22C55E" formatValue={fmtBRL} rotuloMedia="Média" emptyLabel="Sem receita no período." />}
      </SectionCard>

      <SectionCard title="Receita por Categoria" description="Participação de cada categoria de serviço na receita do período." accent="#A855F7">
        {loading
          ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
          : <CategoriaBreakdown data={categoriaView} unidade="receita" listaCompleta formatValue={fmtBRL} formatTotal={fmtBRL} emptyLabel="Sem receita por categoria no período." />}
      </SectionCard>

      {rede.isMaster && !rede.tenantId ? (
        <SectionCard title="Receita por Franquia" description="Participação de cada unidade na receita total da rede no período." accent>
          {loading
            ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
            : <CategoriaBreakdown data={franquiaView} unidade="receita" listaCompleta formatValue={fmtBRL} formatTotal={fmtBRL} emptyLabel="Sem receita por franquia no período." />}
        </SectionCard>
      ) : (
        <SectionCard title="Composição da Receita Líquida" accent="#00C896">
          <RankBarChart
            data={[
              { label: "Receita Bruta", value: receitaBruta, color: "#22C55E" },
              { label: "Comissões da Plataforma", value: comissoesRecebidas, color: "#F59E0B" },
              { label: "Royalties", value: royaltiesRecebidos, color: "#A855F7" },
            ].filter((d) => d.value > 0)}
            formatValue={fmtBRL}
            emptyLabel="Sem dados de composição."
          />
        </SectionCard>
      )}
    </div>
  );
};

export default FinanceiroDashboard;
