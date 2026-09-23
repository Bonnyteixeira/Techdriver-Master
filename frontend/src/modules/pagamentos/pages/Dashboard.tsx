import React, { useMemo, useState } from "react";
import { Activity, Banknote, QrCode, CreditCard, FileText, AlertTriangle, Undo2, Percent } from "lucide-react";
import { listarPagamentos, Payment, PaymentStatus } from "../../../services/payments.service";
import { fmtBRL } from "../../../lib/utils";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { PagamentosPageHeader, PagamentosTopNav, SectionCard, StatTile, METODO_LABEL } from "../components/shared";
import { BarDatum } from "../../financeiro/components/MiniBarChart";
import { TimeSeriesPanel } from "../../dashboard-corporativo/components/TrendChart";
import { DonutBreakdown } from "../../../components/ui/donut-breakdown";
import { useCarregamento } from "../../../hooks/useCarregamento";

type Periodo = "Hoje" | "7 Dias" | "30 Dias" | "90 Dias" | "12 Meses";
const PERIODOS: Periodo[] = ["Hoje", "7 Dias", "30 Dias", "90 Dias", "12 Meses"];

const STATUS_LABEL: Record<PaymentStatus, string> = {
  APROVADO: "Aprovada", PROCESSANDO: "Processando", PENDENTE: "Pendente", CANCELADO: "Cancelada", RECUSADO: "Falhou", ESTORNADO: "Estornada",
};
const STATUS_COR: Record<PaymentStatus, string> = {
  APROVADO: "#00C896", PROCESSANDO: "#3C82FF", PENDENTE: "#6B7280", CANCELADO: "#9CA3AF", RECUSADO: "#EF4444", ESTORNADO: "#F59E0B",
};

function transacoesPorPeriodo(pagamentos: Payment[], periodo: Periodo): BarDatum[] {
  const agora = new Date();
  const limiteMs: Record<Periodo, number> = {
    "Hoje": 24 * 3600 * 1000, "7 Dias": 7 * 24 * 3600 * 1000, "30 Dias": 30 * 24 * 3600 * 1000,
    "90 Dias": 90 * 24 * 3600 * 1000, "12 Meses": 365 * 24 * 3600 * 1000,
  };
  const buckets = new Map<string, number>();
  pagamentos.forEach((p) => {
    const d = new Date(p.createdAt);
    if (agora.getTime() - d.getTime() > limiteMs[periodo]) return;
    let chave: string;
    if (periodo === "Hoje") chave = `${d.getHours().toString().padStart(2, "0")}h`;
    else if (periodo === "7 Dias" || periodo === "30 Dias") chave = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    else if (periodo === "90 Dias") {
      const semanas = Math.floor((agora.getTime() - d.getTime()) / (7 * 24 * 3600 * 1000));
      chave = `Há ${semanas} sem.`;
    } else chave = d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
    buckets.set(chave, (buckets.get(chave) ?? 0) + 1);
  });
  return Array.from(buckets.entries()).map(([label, value]) => ({ label, value })).slice(0, 12);
}

const PagamentosDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [pagamentos, setPagamentos] = useState<Payment[]>([]);
  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");

  const { loading } = useCarregamento(() => {
    return listarPagamentos({ tenantId: rede.tenantId, limit: 500 })
      .then((p) => setPagamentos(p.data));
  }, [rede.tenantId]);

  const hoje = useMemo(() => {
    const inicio = new Date(); inicio.setHours(0, 0, 0, 0);
    return pagamentos.filter((p) => new Date(p.createdAt) >= inicio);
  }, [pagamentos]);

  // Memoizado: `graficoMetodo` depende de `aprovados`; sendo um array novo a cada
  // render, aquele useMemo recalculava sempre (a memoização era só aparente).
  const aprovados = useMemo(() => pagamentos.filter((p) => p.status === "APROVADO"), [pagamentos]);
  const volumeProcessado = aprovados.reduce((s, p) => s + Number(p.amount), 0);
  const pixProcessados = aprovados.filter((p) => p.method === "PIX").length;
  const boletosPagos = aprovados.filter((p) => p.method === "BOLETO").length;
  const cartoesProcessados = aprovados.filter((p) => p.method === "CARTAO_CREDITO" || p.method === "CARTAO_DEBITO").length;
  const falhas = pagamentos.filter((p) => p.status === "RECUSADO").length;
  const reembolsos = pagamentos.filter((p) => p.status === "ESTORNADO").length;
  const taxaAprovacao = pagamentos.length > 0 ? (aprovados.length / pagamentos.length) * 100 : 0;

  const graficoPeriodo = useMemo(() => transacoesPorPeriodo(pagamentos, periodo), [pagamentos, periodo]);

  const graficoMetodo: BarDatum[] = useMemo(() => {
    const soma = new Map<string, number>();
    aprovados.forEach((p) => soma.set(p.method, (soma.get(p.method) ?? 0) + Number(p.amount)));
    return Array.from(soma.entries()).map(([m, value]) => ({ label: METODO_LABEL[m] ?? m, value })).sort((a, b) => b.value - a.value);
  }, [aprovados]);

  const graficoStatus: BarDatum[] = useMemo(() => {
    const contagem = new Map<PaymentStatus, number>();
    pagamentos.forEach((p) => contagem.set(p.status, (contagem.get(p.status) ?? 0) + 1));
    return (Object.keys(STATUS_LABEL) as PaymentStatus[])
      .filter((s) => (contagem.get(s) ?? 0) > 0)
      .map((s) => ({ label: STATUS_LABEL[s], value: contagem.get(s) ?? 0, color: STATUS_COR[s] }));
  }, [pagamentos]);

  return (
    <div className="space-y-4 p-6 text-white">
      <PagamentosPageHeader title="Dashboard" subtitle="Visão executiva operacional dos pagamentos da rede." />
      <PagamentosTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Activity size={18} />} label="Transações Hoje" value={loading ? "—" : hoje.length} accent="#3C82FF" />
        <StatTile icon={<Banknote size={18} />} label="Volume Processado" value={loading ? "—" : fmtBRL(volumeProcessado)} accent="#34D399" />
        <StatTile icon={<QrCode size={18} />} label="PIX Processados" value={loading ? "—" : pixProcessados} accent="#C084FC" helpKey="pagamentos.pix" />
        <StatTile icon={<CreditCard size={18} />} label="Cartões Processados" value={loading ? "—" : cartoesProcessados} accent="#38BDF8" helpKey="pagamentos.cartoes" />
        <StatTile icon={<FileText size={18} />} label="Boletos Processados" value={loading ? "—" : boletosPagos} accent="#FBBF24" />
        <StatTile icon={<AlertTriangle size={18} />} label="Falhas de Pagamento" value={loading ? "—" : falhas} accent="#F87171" />
        <StatTile icon={<Undo2 size={18} />} label="Reembolsos" value={loading ? "—" : reembolsos} accent="#FBBF24" />
        <StatTile icon={<Percent size={18} />} label="Taxa de Aprovação" value={loading ? "—" : `${taxaAprovacao.toFixed(1)}%`} accent="#34D399" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard
          title="Transações por Período"
          accent="#3C82FF"
          actions={
            <select
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value as Periodo)}
              className="relative rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-white outline-none transition focus:border-[#0055FF]"
            >
              {PERIODOS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          }
        >
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <TimeSeriesPanel data={graficoPeriodo} color="#3C82FF" formatValue={(v) => `${v} transações`} emptyLabel="Sem transações no período." />}
        </SectionCard>

        <SectionCard title="Volume por Meio de Pagamento" accent="#34D399">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <DonutBreakdown data={graficoMetodo} unidade="volume" leaderNoun="Método" formatValue={fmtBRL} formatTotal={fmtBRL} emptyLabel="Sem volume aprovado no período." />}
        </SectionCard>
      </div>

      <SectionCard title="Status das Transações" accent="#A855F7">
        {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <DonutBreakdown data={graficoStatus} unidade="transações" leaderNoun="Status" formatValue={(v) => `${v} transações`} emptyLabel="Sem transações no período." />}
      </SectionCard>
    </div>
  );
};

export default PagamentosDashboard;
