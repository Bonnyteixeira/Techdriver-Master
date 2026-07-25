import React, { useEffect, useMemo, useState } from "react";
import { Activity, Banknote, QrCode, CreditCard, FileText, AlertTriangle, Undo2, Percent } from "lucide-react";
import { listarPagamentos, Payment, PaymentStatus } from "../../../services/payments.service";
import { listarPassageiros } from "../../../services/passageiros.service";
import { gerarBoletos } from "../../../services/pagamentos-mock.service";
import { fmtBRL } from "../../../lib/utils";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { PagamentosPageHeader, PagamentosTopNav, SectionCard, StatTile, METODO_LABEL } from "../components/shared";
import MiniBarChart, { BarDatum } from "../../financeiro/components/MiniBarChart";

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
  const [boletosPagos, setBoletosPagos] = useState(0);
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarPagamentos({ tenantId: rede.tenantId, limit: 500 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 300 }),
    ]).then(([p, u]) => {
      setPagamentos(p.data);
      const boletos = gerarBoletos(u.data.map((x) => ({ id: x.id, name: x.name, tenantId: x.tenantId })));
      setBoletosPagos(boletos.filter((b) => b.status === "PAGO").length);
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const hoje = useMemo(() => {
    const inicio = new Date(); inicio.setHours(0, 0, 0, 0);
    return pagamentos.filter((p) => new Date(p.createdAt) >= inicio);
  }, [pagamentos]);

  const aprovados = pagamentos.filter((p) => p.status === "APROVADO");
  const volumeProcessado = aprovados.reduce((s, p) => s + Number(p.amount), 0);
  const pixProcessados = aprovados.filter((p) => p.method === "PIX").length;
  const cartoesProcessados = aprovados.filter((p) => p.method === "CARTAO_CREDITO" || p.method === "CARTAO_DEBITO").length;
  const falhas = pagamentos.filter((p) => p.status === "RECUSADO").length;
  const reembolsos = pagamentos.filter((p) => p.status === "ESTORNADO").length;
  const taxaAprovacao = pagamentos.length > 0 ? (aprovados.length / pagamentos.length) * 100 : 0;

  const graficoPeriodo = useMemo(() => transacoesPorPeriodo(pagamentos, periodo), [pagamentos, periodo]);

  const graficoMetodo: BarDatum[] = useMemo(() => {
    const soma = new Map<string, number>();
    aprovados.forEach((p) => soma.set(p.method, (soma.get(p.method) ?? 0) + Number(p.amount)));
    return Array.from(soma.entries()).map(([m, value]) => ({ label: METODO_LABEL[m] ?? m, value, color: "#3C82FF" })).sort((a, b) => b.value - a.value);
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
        <StatTile icon={<Activity size={18} />} label="Transações Hoje" value={loading ? "—" : hoje.length} accent="text-[#3C82FF]" />
        <StatTile icon={<Banknote size={18} />} label="Volume Processado" value={loading ? "—" : fmtBRL(volumeProcessado)} accent="text-emerald-400" />
        <StatTile icon={<QrCode size={18} />} label="PIX Processados" value={loading ? "—" : pixProcessados} accent="text-purple-400" helpKey="pagamentos.pix" />
        <StatTile icon={<CreditCard size={18} />} label="Cartões Processados" value={loading ? "—" : cartoesProcessados} accent="text-sky-400" helpKey="pagamentos.cartoes" />
        <StatTile icon={<FileText size={18} />} label="Boletos Processados" value={loading ? "—" : boletosPagos} accent="text-amber-400" />
        <StatTile icon={<AlertTriangle size={18} />} label="Falhas de Pagamento" value={loading ? "—" : falhas} accent="text-red-400" />
        <StatTile icon={<Undo2 size={18} />} label="Reembolsos" value={loading ? "—" : reembolsos} accent="text-amber-400" />
        <StatTile icon={<Percent size={18} />} label="Taxa de Aprovação" value={loading ? "—" : `${taxaAprovacao.toFixed(1)}%`} accent="text-emerald-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard
          title="Transações por Período"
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
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoPeriodo} formatValue={(v) => `${v} transações`} />}
        </SectionCard>

        <SectionCard title="Volume por Meio de Pagamento">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoMetodo} />}
        </SectionCard>
      </div>

      <SectionCard title="Status das Transações">
        {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoStatus} formatValue={(v) => `${v} transações`} />}
      </SectionCard>
    </div>
  );
};

export default PagamentosDashboard;
