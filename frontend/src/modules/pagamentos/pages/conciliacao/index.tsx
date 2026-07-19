import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock3, AlertTriangle, XCircle, RefreshCw, Info } from "lucide-react";
import { listarPagamentos, Payment, consultarGateway } from "../../../../services/payments.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { PagamentosPageHeader, PagamentosTopNav, StatTile } from "../../components/shared";

type StatusConciliacao = "CONCILIADO" | "PENDENTE" | "DIVERGENCIA" | "FALHA";

interface LinhaConciliacao {
  payment: Payment;
  gatewayStatus: string | null;
  gatewayValue: number | null;
  status: StatusConciliacao;
}

const AMOSTRA = 20;

const STATUS_CFG: Record<StatusConciliacao, { label: string; cls: string; icon: React.ReactNode }> = {
  CONCILIADO: { label: "Conciliado", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40", icon: <CheckCircle2 size={13} /> },
  PENDENTE: { label: "Pendente", cls: "text-neutral-400 bg-neutral-800 border-neutral-700", icon: <Clock3 size={13} /> },
  DIVERGENCIA: { label: "Divergência", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40", icon: <AlertTriangle size={13} /> },
  FALHA: { label: "Falha", cls: "text-red-300 bg-red-500/10 border-red-800/40", icon: <XCircle size={13} /> },
};

const Conciliacao: React.FC = () => {
  const rede = useRedeVisao();
  const [linhas, setLinhas] = useState<LinhaConciliacao[]>([]);
  const [pendentesForaAmostra, setPendentesForaAmostra] = useState(0);
  const [loading, setLoading] = useState(true);

  const executar = () => {
    setLoading(true);
    listarPagamentos({ tenantId: rede.tenantId, limit: 300 }).then(async (r) => {
      const comGateway = r.data.filter((p) => p.asaasPaymentId);
      const amostra = comGateway.slice(0, AMOSTRA);
      setPendentesForaAmostra(Math.max(0, comGateway.length - AMOSTRA));

      const resultados = await Promise.all(amostra.map(async (payment): Promise<LinhaConciliacao> => {
        try {
          const remoto = await consultarGateway(payment.id);
          if (!remoto) return { payment, gatewayStatus: null, gatewayValue: null, status: "FALHA" };
          const divergente = Math.abs(Number(payment.amount) - remoto.gatewayValue) > 0.01;
          return { payment, gatewayStatus: remoto.gatewayStatus, gatewayValue: remoto.gatewayValue, status: divergente ? "DIVERGENCIA" : "CONCILIADO" };
        } catch {
          return { payment, gatewayStatus: null, gatewayValue: null, status: "FALHA" };
        }
      }));
      setLinhas(resultados);
    }).finally(() => setLoading(false));
  };

  useEffect(executar, [rede.tenantId]);

  const conciliadas = linhas.filter((l) => l.status === "CONCILIADO").length;
  const divergencias = linhas.filter((l) => l.status === "DIVERGENCIA").length;
  const falhas = linhas.filter((l) => l.status === "FALHA").length;

  return (
    <div className="space-y-4 p-6 text-white">
      <PagamentosPageHeader
        title="Conciliação"
        subtitle="Validação em tempo real entre o sistema TechDriver e o gateway de pagamento."
        actions={<button onClick={executar} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800 disabled:opacity-50"><RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Reconciliar Agora</button>}
      />
      <PagamentosTopNav />
      <RedeVisaoBar />

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-3 text-xs text-blue-200">
        <Info size={15} className="mt-0.5 shrink-0" />
        <p>Somente transações PIX processadas via gateway (Asaas) possuem um registro remoto para conciliar. A amostra em tempo real é limitada a {AMOSTRA} transações por execução para não sobrecarregar o gateway.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<CheckCircle2 size={18} />} label="Transações Conciliadas" value={loading ? "—" : conciliadas} accent="text-emerald-400" />
        <StatTile icon={<Clock3 size={18} />} label="Pendentes" value={loading ? "—" : pendentesForaAmostra} accent="text-neutral-400" />
        <StatTile icon={<AlertTriangle size={18} />} label="Divergências" value={loading ? "—" : divergencias} accent="text-amber-400" />
        <StatTile icon={<XCircle size={18} />} label="Falhas" value={loading ? "—" : falhas} accent="text-red-400" />
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Transação</th>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3 text-right">Gateway</th>
              <th className="px-4 py-3 text-right">Sistema</th>
              <th className="px-4 py-3 text-right">Diferença</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Consultando gateway...</td></tr>
            ) : linhas.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhuma transação com gateway associado para conciliar.</td></tr>
            ) : linhas.map(({ payment, gatewayStatus, gatewayValue, status }) => {
              const cfg = STATUS_CFG[status];
              const diferenca = gatewayValue != null ? gatewayValue - Number(payment.amount) : null;
              return (
                <tr key={payment.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-mono text-xs font-semibold text-white">#{payment.id.slice(0, 8).toUpperCase()}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(payment.createdAt)}</td>
                  <td className="px-4 py-2.5 align-middle text-right text-neutral-300">{gatewayValue != null ? `${fmtBRL(gatewayValue)} (${gatewayStatus})` : "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-right text-neutral-300">{fmtBRL(Number(payment.amount))}</td>
                  <td className={`px-4 py-2.5 align-middle text-right ${diferenca && Math.abs(diferenca) > 0.01 ? "text-amber-400" : "text-neutral-500"}`}>{diferenca != null ? fmtBRL(diferenca) : "—"}</td>
                  <td className="px-4 py-2.5 align-middle"><span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.icon} {cfg.label}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Conciliacao;
