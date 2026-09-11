import React, { useEffect, useMemo, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, PiggyBank, TrendingUp } from "lucide-react";
import { listarTransacoesRede, estatisticasCarteiras, WalletStats, WalletTransaction } from "../../../../services/wallets.service";
import { fmtBRL } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { FinanceiroPageHeader, FinanceiroTopNav, SectionCard, StatTile } from "../../components/shared";
import { BarDatum } from "../../components/MiniBarChart";
import { TimeSeriesPanel } from "../../../dashboard-corporativo/components/TrendChart";

const ENTRADA_TIPOS: WalletTransaction["type"][] = ["CREDITO", "COMISSAO"];
type Granularidade = "Fluxo Diário" | "Fluxo Semanal" | "Fluxo Mensal";

function bucketizar(transacoes: WalletTransaction[], granularidade: Granularidade): BarDatum[] {
  const buckets = new Map<string, number>();
  const janelaDias = granularidade === "Fluxo Diário" ? 14 : granularidade === "Fluxo Semanal" ? 90 : 365;
  const limite = new Date(); limite.setDate(limite.getDate() - janelaDias);
  transacoes.forEach((t) => {
    const d = new Date(t.createdAt);
    if (d < limite) return;
    const net = (ENTRADA_TIPOS.includes(t.type) ? 1 : -1) * Number(t.amount);
    let chave: string;
    if (granularidade === "Fluxo Diário") chave = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    else if (granularidade === "Fluxo Semanal") {
      const semanas = Math.floor((Date.now() - d.getTime()) / (7 * 24 * 3600 * 1000));
      chave = `Há ${semanas} sem.`;
    } else chave = d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
    buckets.set(chave, (buckets.get(chave) ?? 0) + net);
  });
  return Array.from(buckets.entries()).map(([label, value]) => ({ label, value: Math.abs(value), color: value >= 0 ? "#00C896" : "#EF4444" })).slice(0, 14);
}

const FluxoCaixa: React.FC = () => {
  const rede = useRedeVisao();
  const [stats, setStats] = useState<WalletStats | null>(null);
  const [transacoes, setTransacoes] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [granularidade, setGranularidade] = useState<Granularidade>("Fluxo Diário");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      estatisticasCarteiras(rede.tenantId),
      listarTransacoesRede({ tenantId: rede.tenantId, limit: 500 }),
    ]).then(([s, t]) => { setStats(s); setTransacoes(t.data); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const saldoProjetado = useMemo(() => {
    if (!stats) return 0;
    const limite30d = new Date(); limite30d.setDate(limite30d.getDate() - 30);
    const recentes = transacoes.filter((t) => new Date(t.createdAt) >= limite30d);
    const netUltimos30d = recentes.reduce((s, t) => s + (ENTRADA_TIPOS.includes(t.type) ? 1 : -1) * Number(t.amount), 0);
    const mediaDiaria = netUltimos30d / 30;
    return stats.saldoLiquido + mediaDiaria * 30;
  }, [stats, transacoes]);

  const grafico = useMemo(() => bucketizar(transacoes, granularidade), [transacoes, granularidade]);

  return (
    <div className="space-y-4 p-6 text-white">
      <FinanceiroPageHeader title="Fluxo de Caixa" subtitle="Visão financeira consolidada de entradas e saídas da rede." />
      <FinanceiroTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<ArrowUpCircle size={18} />} label="Entradas" value={loading ? "—" : fmtBRL(stats?.entradas ?? 0)} accent="#00C896" />
        <StatTile icon={<ArrowDownCircle size={18} />} label="Saídas" value={loading ? "—" : fmtBRL(stats?.saidas ?? 0)} accent="#EF4444" />
        <StatTile icon={<PiggyBank size={18} />} label="Saldo Atual" value={loading ? "—" : fmtBRL(stats?.saldoLiquido ?? 0)} accent="#3C82FF" helpKey="financeiro.saldo_atual" />
        <StatTile icon={<TrendingUp size={18} />} label="Saldo Projetado (30d)" value={loading ? "—" : fmtBRL(saldoProjetado)} accent="#A855F7" />
      </div>

      <SectionCard
        title="Fluxo de Caixa"
        description="Variação líquida (entradas − saídas) por período."
        accent
        actions={
          <select
            value={granularidade}
            onChange={(e) => setGranularidade(e.target.value as Granularidade)}
            className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-white outline-none transition focus:border-[#0055FF]"
          >
            {(["Fluxo Diário", "Fluxo Semanal", "Fluxo Mensal"] as Granularidade[]).map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        }
      >
        {loading
          ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
          : <TimeSeriesPanel data={grafico} color="#3C82FF" formatValue={fmtBRL} rotuloMedia="Média" emptyLabel="Sem movimentação no período." />}
      </SectionCard>
    </div>
  );
};

export default FluxoCaixa;
