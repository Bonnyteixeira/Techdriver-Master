import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, Circle, Info, Send, Server, PlayCircle, FileCheck } from "lucide-react";
import { listarPagamentos, Payment, PaymentStatus } from "../../../../services/payments.service";
import { fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { PagamentosPageHeader, PagamentosTopNav, SectionCard, PagamentoStatusBadge, METODO_LABEL } from "../../components/shared";

type Periodo = "Todos" | "Hoje" | "7 Dias" | "30 Dias";
const PAGE_SIZE = 10;

const TERMINAIS: PaymentStatus[] = ["APROVADO", "RECUSADO", "CANCELADO", "ESTORNADO"];

interface Etapa { label: string; icon: React.ReactNode; data: string | null; }

function construirTimeline(p: Payment): Etapa[] {
  const inicio = new Date(p.createdAt).getTime();
  const fim = new Date(p.updatedAt).getTime();
  const concluido = TERMINAIS.includes(p.status);
  const frac = (f: number) => new Date(inicio + (fim - inicio) * f).toISOString();
  return [
    { label: "Criação", icon: <Circle size={14} />, data: p.createdAt },
    { label: "Envio ao Gateway", icon: <Send size={14} />, data: p.asaasPaymentId ? frac(0.15) : (concluido ? frac(0.15) : null) },
    { label: "Processamento", icon: <PlayCircle size={14} />, data: concluido || p.status === "PROCESSANDO" ? frac(0.45) : null },
    { label: "Resposta do Gateway", icon: <Server size={14} />, data: concluido ? frac(0.75) : null },
    { label: "Confirmação", icon: <FileCheck size={14} />, data: concluido ? frac(0.92) : null },
    { label: "Conclusão", icon: <CheckCircle2 size={14} />, data: concluido ? p.updatedAt : null },
  ];
}

const LogsTransacoes: React.FC = () => {
  const rede = useRedeVisao();
  const [searchParams, setSearchParams] = useSearchParams();
  const [pagamentos, setPagamentos] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);

  const [busca, setBusca] = useState(searchParams.get("codigo") ?? "");
  const [gatewayFiltro, setGatewayFiltro] = useState<"TODOS" | "ASAAS" | "SEM_GATEWAY">("TODOS");
  const [statusFiltro, setStatusFiltro] = useState<PaymentStatus | "TODOS">("TODOS");
  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");
  const [selecionadoId, setSelecionadoId] = useState<string | null>(searchParams.get("codigo"));
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    setLoading(true);
    listarPagamentos({ tenantId: rede.tenantId, limit: 500 }).then((r) => setPagamentos(r.data)).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const filtrados = useMemo(() => {
    const agora = new Date();
    const limiteDias: Record<Periodo, number | null> = { "Todos": null, "Hoje": 1, "7 Dias": 7, "30 Dias": 30 };
    return pagamentos.filter((p) => {
      if (busca && !p.id.toLowerCase().includes(busca.toLowerCase())) return false;
      if (gatewayFiltro === "ASAAS" && !p.asaasPaymentId) return false;
      if (gatewayFiltro === "SEM_GATEWAY" && p.asaasPaymentId) return false;
      if (statusFiltro !== "TODOS" && p.status !== statusFiltro) return false;
      const dias = limiteDias[periodo];
      if (dias != null) {
        const limite = new Date(agora); limite.setDate(agora.getDate() - dias);
        if (new Date(p.createdAt) < limite) return false;
      }
      return true;
    });
  }, [pagamentos, busca, gatewayFiltro, statusFiltro, periodo]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const selecionado = pagamentos.find((p) => p.id === selecionadoId) ?? null;
  const timeline = selecionado ? construirTimeline(selecionado) : [];

  const selecionar = (id: string) => {
    setSelecionadoId(id);
    setSearchParams({ codigo: id });
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <PagamentosPageHeader title="Logs de Transações" subtitle="Auditoria completa do ciclo de processamento de cada pagamento." />
      <PagamentosTopNav />
      <RedeVisaoBar />

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-3 text-xs text-blue-200">
        <Info size={15} className="mt-0.5 shrink-0" />
        <p>A timeline é reconstruída a partir dos horários reais de criação e última atualização — o backend ainda não grava um carimbo por etapa individual do processamento.</p>
      </div>

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-nowrap items-end gap-2 overflow-x-auto">
          <div className="w-40 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Código</label>
            <input value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} placeholder="Buscar..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
          </div>
          <div className="w-32 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Gateway</label>
            <select value={gatewayFiltro} onChange={(e) => { setGatewayFiltro(e.target.value as typeof gatewayFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              <option value="ASAAS">Asaas</option>
              <option value="SEM_GATEWAY">Sem gateway</option>
            </select>
          </div>
          <div className="w-32 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Status</label>
            <select value={statusFiltro} onChange={(e) => { setStatusFiltro(e.target.value as typeof statusFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              <option value="APROVADO">Aprovada</option>
              <option value="PROCESSANDO">Processando</option>
              <option value="PENDENTE">Pendente</option>
              <option value="CANCELADO">Cancelada</option>
              <option value="RECUSADO">Falhou</option>
              <option value="ESTORNADO">Estornada</option>
            </select>
          </div>
          <div className="w-28 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Período</label>
            <select value={periodo} onChange={(e) => { setPeriodo(e.target.value as Periodo); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              {(["Todos", "Hoje", "7 Dias", "30 Dias"] as Periodo[]).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Código</th>
                <th className="px-4 py-3">Método</th>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : pageItems.length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-neutral-400">Nenhuma transação encontrada.</td></tr>
              ) : pageItems.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => selecionar(p.id)}
                  className={`cursor-pointer border-b border-neutral-800 transition hover:bg-neutral-900/60 ${selecionadoId === p.id ? "bg-blue-500/10" : ""}`}
                >
                  <td className="px-4 py-2.5 align-middle font-mono text-xs font-semibold text-white">#{p.id.slice(0, 8).toUpperCase()}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{METODO_LABEL[p.method]}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(p.createdAt)}</td>
                  <td className="px-4 py-2.5 align-middle"><PagamentoStatusBadge status={p.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>

          {!loading && filtrados.length > 0 && (
            <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
              <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} transações</span>
              <div className="flex gap-1.5">
                <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Anterior</button>
                <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Próxima</button>
              </div>
            </div>
          )}
        </div>

        <SectionCard title="Timeline de Processamento" description={selecionado ? `Transação #${selecionado.id.slice(0, 8).toUpperCase()}` : "Selecione uma transação na lista."} accent={selecionado ? "#34D399" : undefined}>
          {!selecionado ? (
            <p className="py-8 text-center text-sm text-neutral-500">Nenhuma transação selecionada.</p>
          ) : (
            <ol className="space-y-0">
              {timeline.map((etapa, idx) => (
                <li key={etapa.label} className="relative flex gap-3 pb-5 pl-1 last:pb-0">
                  {idx < timeline.length - 1 && <span className="absolute left-[15px] top-6 h-full w-px bg-neutral-800" />}
                  <span className={`z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${etapa.data ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-neutral-700 bg-neutral-900 text-neutral-600"}`}>
                    {etapa.icon}
                  </span>
                  <div>
                    <p className={`text-sm font-semibold ${etapa.data ? "text-white" : "text-neutral-600"}`}>{etapa.label}</p>
                    <p className="text-xs text-neutral-500">{etapa.data ? fmtDateTime(etapa.data) : "Aguardando"}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </SectionCard>
      </div>
    </div>
  );
};

export default LogsTransacoes;
