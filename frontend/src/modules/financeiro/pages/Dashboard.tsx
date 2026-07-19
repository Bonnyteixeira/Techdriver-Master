import React, { useEffect, useMemo, useState } from "react";
import { Banknote, Wallet as WalletIcon, TrendingUp, Landmark, Calendar, Percent, Clock, PiggyBank } from "lucide-react";
import { listarCorridas, estatisticasCorridas, Corrida, CorridasStats } from "../../../services/corridas.service";
import { listarVeiculos, Veiculo, VeiculoCategoria } from "../../../services/veiculos.service";
import { listarMotoristas } from "../../../services/motoristas.service";
import { billingPlansService, SubscriptionWithDetails } from "../../../services/billing-plans.service";
import { getFinancialSummary } from "../../../services/franchisees.service";
import { estatisticasCarteiras, listarTransacoesRede, WalletStats } from "../../../services/wallets.service";
import { gerarDiarias } from "../../../services/financeiro-mock.service";
import { fmtBRL } from "../../../lib/utils";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { FinanceiroPageHeader, FinanceiroTopNav, SectionCard, StatTile } from "../components/shared";
import MiniBarChart, { BarDatum } from "../components/MiniBarChart";

const CATEGORIA_LABEL: Record<VeiculoCategoria, string> = {
  ECONOMICO: "Econômico", CONFORTO: "Executivo", PREMIUM: "Taxi", SUV: "SUV", VAN: "Van", MOTO: "Moto",
};

type Periodo = "Hoje" | "7 Dias" | "30 Dias" | "90 Dias" | "12 Meses";
const PERIODOS: Periodo[] = ["Hoje", "7 Dias", "30 Dias", "90 Dias", "12 Meses"];

function receitaPorPeriodo(corridas: Corrida[], periodo: Periodo): BarDatum[] {
  const agora = new Date();
  const limiteMs: Record<Periodo, number> = {
    "Hoje": 24 * 3600 * 1000, "7 Dias": 7 * 24 * 3600 * 1000, "30 Dias": 30 * 24 * 3600 * 1000,
    "90 Dias": 90 * 24 * 3600 * 1000, "12 Meses": 365 * 24 * 3600 * 1000,
  };
  const buckets = new Map<string, number>();
  corridas.forEach((c) => {
    const d = new Date(c.createdAt);
    if (agora.getTime() - d.getTime() > limiteMs[periodo]) return;
    let chave: string;
    if (periodo === "Hoje") chave = `${d.getHours().toString().padStart(2, "0")}h`;
    else if (periodo === "7 Dias" || periodo === "30 Dias") chave = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    else if (periodo === "90 Dias") {
      const semanas = Math.floor((agora.getTime() - d.getTime()) / (7 * 24 * 3600 * 1000));
      chave = `Há ${semanas} sem.`;
    } else chave = d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
    buckets.set(chave, (buckets.get(chave) ?? 0) + (c.valorTotal ?? 0));
  });
  return Array.from(buckets.entries()).map(([label, value]) => ({ label, value })).slice(0, 12);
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
      listarMotoristas({ tenantId, status: "ATIVO", limit: 300 }),
      billingPlansService.listarAssinaturas(tenantId),
      estatisticasCarteiras(tenantId),
      listarTransacoesRede({ tenantId, type: "SAQUE", limit: 200 }),
      tenantId
        ? getFinancialSummary(tenantId).then((r) => r.royaltyEstimado as number)
        : rede.tenants.length > 0
          ? Promise.all(rede.tenants.map((t) => getFinancialSummary(t.id).then((r) => r.royaltyEstimado as number).catch(() => 0))).then((v) => v.reduce((s, x) => s + x, 0))
          : Promise.resolve(0),
    ]).then(([st, cData, vData, mData, subs, wStats, saques, royalties]) => {
      setStats(st);
      setCorridas(cData.data);
      setVeiculos(vData.data);
      setAssinaturas(subs);
      setDiariasReceita(gerarDiarias(mData.data.map((m) => ({ id: m.id, name: m.name, tenantId: m.tenantId })), 25, 30).filter((d) => d.status === "PAGA").reduce((s, d) => s + d.valor, 0));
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
      .map(([categoria, value]) => ({ label: CATEGORIA_LABEL[categoria], value, color: "#3C82FF" }))
      .sort((a, b) => b.value - a.value);
  }, [corridas, veiculoPorId]);

  const graficoFranquia: BarDatum[] = useMemo(() => {
    if (!rede.isMaster || rede.tenantId) return [];
    const somaPorTenant = new Map<string, number>();
    corridas.forEach((c) => somaPorTenant.set(c.tenantId, (somaPorTenant.get(c.tenantId) ?? 0) + (c.valorTotal ?? 0)));
    return Array.from(somaPorTenant.entries())
      .map(([tenantId, value]) => ({ label: rede.tenants.find((t) => t.id === tenantId)?.name ?? "Franquia", value, color: "#00C896" }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [corridas, rede.isMaster, rede.tenantId, rede.tenants]);

  return (
    <div className="space-y-4 p-6 text-white">
      <FinanceiroPageHeader title="Dashboard Financeiro" subtitle="Visão executiva da saúde financeira da rede TechDriver." />
      <FinanceiroTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Banknote size={18} />} label="Receita Bruta" value={loading ? "—" : fmtBRL(receitaBruta)} accent="text-emerald-400" />
        <StatTile icon={<TrendingUp size={18} />} label="Receita Líquida" value={loading ? "—" : fmtBRL(receitaLiquida)} accent="text-[#3C82FF]" />
        <StatTile icon={<Landmark size={18} />} label="Royalties Recebidos" value={loading ? "—" : fmtBRL(royaltiesRecebidos)} accent="text-purple-400" />
        <StatTile icon={<Calendar size={18} />} label="Mensalidades Recebidas" value={loading ? "—" : fmtBRL(mensalidadesRecebidas)} accent="text-amber-400" />
        <StatTile icon={<Clock size={18} />} label="Diárias Recebidas" value={loading ? "—" : fmtBRL(diariasReceita)} accent="text-sky-400" />
        <StatTile icon={<Percent size={18} />} label="Comissões Recebidas" value={loading ? "—" : fmtBRL(comissoesRecebidas)} accent="text-emerald-400" />
        <StatTile icon={<WalletIcon size={18} />} label="Repasses Pendentes" value={loading ? "—" : repassesPendentes} accent="text-red-400" />
        <StatTile icon={<PiggyBank size={18} />} label="Saldo Atual" value={loading ? "—" : fmtBRL(walletStats?.saldoLiquido ?? 0)} accent="text-emerald-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard
          title="Receita por Período"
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
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoPeriodo} />}
        </SectionCard>

        <SectionCard title="Receita por Categoria">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoCategoria} />}
        </SectionCard>
      </div>

      {rede.isMaster && !rede.tenantId && (
        <SectionCard title="Receita por Franquia" description="Comparativo entre as franquias da rede no período selecionado.">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoFranquia} />}
        </SectionCard>
      )}
    </div>
  );
};

export default FinanceiroDashboard;
