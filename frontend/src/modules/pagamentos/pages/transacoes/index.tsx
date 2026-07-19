import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, Eye, MoreHorizontal, RefreshCw, ScrollText, Search, Server } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../../../components/ui/dropdown-menu";
import { listarPagamentos, Payment, PaymentMethod, PaymentStatus, consultarGateway, reprocessarPagamento } from "../../../../services/payments.service";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { PagamentosPageHeader, PagamentosTopNav, PagamentoStatusBadge, METODO_LABEL, exportarCsv } from "../../components/shared";
import VisualizarTransacaoModal from "../../components/VisualizarTransacaoModal";

const PAGE_SIZE = 10;
type Periodo = "Todos" | "Hoje" | "7 Dias" | "30 Dias" | "90 Dias";

const Transacoes: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const [pagamentos, setPagamentos] = useState<Payment[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [loading, setLoading] = useState(true);
  const [processando, setProcessando] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const [busca, setBusca] = useState("");
  const [motoristaFiltro, setMotoristaFiltro] = useState("TODOS");
  const [passageiroFiltro, setPassageiroFiltro] = useState("TODOS");
  const [metodoFiltro, setMetodoFiltro] = useState<PaymentMethod | "TODOS">("TODOS");
  const [statusFiltro, setStatusFiltro] = useState<PaymentStatus | "TODOS">("TODOS");
  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");
  const [pagina, setPagina] = useState(1);
  const [visualizandoId, setVisualizandoId] = useState<string | null>(null);

  const carregar = () => {
    setLoading(true);
    Promise.all([
      listarPagamentos({ tenantId: rede.tenantId, limit: 500 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 300 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 300 }),
    ]).then(([p, pa, m]) => { setPagamentos(p.data); setPassageiros(pa.data); setMotoristas(m.data); }).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const passageiroPorId = useMemo(() => new Map(passageiros.map((p) => [p.id, p])), [passageiros]);
  const motoristaPorId = useMemo(() => new Map(motoristas.map((m) => [m.id, m])), [motoristas]);

  const filtrados = useMemo(() => {
    const agora = new Date();
    const limiteDias: Record<Periodo, number | null> = { "Todos": null, "Hoje": 1, "7 Dias": 7, "30 Dias": 30, "90 Dias": 90 };
    return pagamentos.filter((p) => {
      if (busca && !p.id.toLowerCase().includes(busca.toLowerCase())) return false;
      if (motoristaFiltro !== "TODOS" && p.driverId !== motoristaFiltro) return false;
      if (passageiroFiltro !== "TODOS" && p.passengerId !== passageiroFiltro) return false;
      if (metodoFiltro !== "TODOS" && p.method !== metodoFiltro) return false;
      if (statusFiltro !== "TODOS" && p.status !== statusFiltro) return false;
      const dias = limiteDias[periodo];
      if (dias != null) {
        const limite = new Date(agora); limite.setDate(agora.getDate() - dias);
        if (new Date(p.createdAt) < limite) return false;
      }
      return true;
    });
  }, [pagamentos, busca, motoristaFiltro, passageiroFiltro, metodoFiltro, statusFiltro, periodo]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const handleConsultarGateway = async (p: Payment) => {
    setProcessando(p.id);
    try {
      const r = await consultarGateway(p.id);
      setMensagem(r ? `Gateway: ${r.gatewayStatus} · Valor: ${fmtBRL(r.gatewayValue)}` : "Esta transação não possui registro no gateway (pagamento não-PIX ou não processado via Asaas).");
    } catch {
      setMensagem("Não foi possível consultar o gateway agora.");
    } finally {
      setProcessando(null);
      setTimeout(() => setMensagem(null), 5000);
    }
  };

  const handleReprocessar = async (p: Payment) => {
    setProcessando(p.id);
    try {
      await reprocessarPagamento(p.id);
      setMensagem(`Transação #${p.id.slice(0, 8).toUpperCase()} reprocessada com sucesso.`);
      carregar();
    } catch {
      setMensagem("Falha ao reprocessar — verifique o status atual da transação.");
    } finally {
      setProcessando(null);
      setTimeout(() => setMensagem(null), 5000);
    }
  };

  const linhas = () => filtrados.map((p) => [
    `#${p.id.slice(0, 8).toUpperCase()}`, fmtDateTime(p.createdAt), passageiroPorId.get(p.passengerId)?.name ?? "—",
    METODO_LABEL[p.method], Number(p.amount).toFixed(2), p.asaasPaymentId ? "Asaas" : "—", p.status,
  ]);
  const header = ["Código", "Data", "Usuário", "Método", "Valor", "Gateway", "Status"];

  return (
    <div className="space-y-4 p-6 text-white">
      <PagamentosPageHeader
        title="Transações"
        subtitle="Central principal de pagamentos da plataforma."
        actions={<button onClick={() => exportarCsv("transacoes", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <PagamentosTopNav />
      <RedeVisaoBar />

      {mensagem && <div className="rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-2.5 text-sm text-blue-200">{mensagem}</div>}

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-nowrap items-end gap-2 overflow-x-auto">
          <div className="w-40 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Código</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-neutral-500" />
              <input value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} placeholder="Buscar..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-1.5 pl-7 pr-2 text-xs text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <div className="w-36 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Motorista</label>
            <select value={motoristaFiltro} onChange={(e) => { setMotoristaFiltro(e.target.value); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {motoristas.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div className="w-36 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Passageiro</label>
            <select value={passageiroFiltro} onChange={(e) => { setPassageiroFiltro(e.target.value); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {passageiros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div className="w-36 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Método</label>
            <select value={metodoFiltro} onChange={(e) => { setMetodoFiltro(e.target.value as typeof metodoFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {Object.entries(METODO_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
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
              {(["Todos", "Hoje", "7 Dias", "30 Dias", "90 Dias"] as Periodo[]).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Usuário</th>
              <th className="px-4 py-3">Método</th>
              <th className="px-4 py-3 text-right">Valor</th>
              <th className="px-4 py-3">Gateway</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando transações...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhuma transação encontrada.</td></tr>
            ) : pageItems.map((p) => (
              <tr key={p.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-mono text-xs font-semibold text-white">#{p.id.slice(0, 8).toUpperCase()}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(p.createdAt)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{passageiroPorId.get(p.passengerId)?.name ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{METODO_LABEL[p.method]}</td>
                <td className="px-4 py-2.5 align-middle text-right text-white">{fmtBRL(Number(p.amount))}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{p.asaasPaymentId ? "Asaas" : "—"}</td>
                <td className="px-4 py-2.5 align-middle"><PagamentoStatusBadge status={p.status} /></td>
                <td className="px-4 py-2.5 align-middle">
                  <DropdownMenu>
                    <DropdownMenuTrigger disabled={processando === p.id} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white disabled:opacity-50">
                      {processando === p.id ? <RefreshCw size={16} className="animate-spin" /> : <MoreHorizontal size={16} />}
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" sideOffset={8}>
                      <DropdownMenuItem onClick={() => setVisualizandoId(p.id)}><Eye size={16} /> Visualizar</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => void handleConsultarGateway(p)}><Server size={16} /> Consultar Gateway</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => navigate(`/pagamentos/logs?codigo=${p.id}`)}><ScrollText size={16} /> Ver Log</DropdownMenuItem>
                      {(p.status === "RECUSADO" || p.status === "CANCELADO" || p.status === "PENDENTE") && (
                        <DropdownMenuItem onClick={() => void handleReprocessar(p)}><RefreshCw size={16} /> Reprocessar</DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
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

      <VisualizarTransacaoModal paymentId={visualizandoId} onClose={() => setVisualizandoId(null)} />
    </div>
  );
};

export default Transacoes;
