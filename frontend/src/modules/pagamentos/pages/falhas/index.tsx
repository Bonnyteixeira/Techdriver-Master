import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, Eye, MoreHorizontal, RefreshCw, ScrollText, Server } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../../../components/ui/dropdown-menu";
import { listarPagamentos, Payment, consultarGateway, reprocessarPagamento } from "../../../../services/payments.service";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { PagamentosPageHeader, PagamentosTopNav, PagamentoStatusBadge, METODO_LABEL, erroDescricao, exportarCsv } from "../../components/shared";
import VisualizarTransacaoModal from "../../components/VisualizarTransacaoModal";

const PAGE_SIZE = 10;

const FalhasPendencias: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const [pagamentos, setPagamentos] = useState<Payment[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [loading, setLoading] = useState(true);
  const [processando, setProcessando] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [visualizandoId, setVisualizandoId] = useState<string | null>(null);
  const [pagina, setPagina] = useState(1);

  const carregar = () => {
    setLoading(true);
    Promise.all([
      listarPagamentos({ tenantId: rede.tenantId, limit: 500 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 300 }),
    ]).then(([p, u]) => {
      setPagamentos(p.data.filter((x) => x.status === "RECUSADO" || x.status === "CANCELADO" || x.status === "PENDENTE"));
      setPassageiros(u.data);
    }).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const passageiroPorId = useMemo(() => new Map(passageiros.map((p) => [p.id, p])), [passageiros]);

  const totalPaginas = Math.max(1, Math.ceil(pagamentos.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = pagamentos.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const handleConsultarGateway = async (p: Payment) => {
    setProcessando(p.id);
    try {
      const r = await consultarGateway(p.id);
      setMensagem(r ? `Gateway: ${r.gatewayStatus} · Valor: ${fmtBRL(r.gatewayValue)}` : "Esta transação não possui registro no gateway.");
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
      setMensagem("Falha ao reprocessar a transação.");
    } finally {
      setProcessando(null);
      setTimeout(() => setMensagem(null), 5000);
    }
  };

  const linhas = () => pagamentos.map((p) => [`#${p.id.slice(0, 8).toUpperCase()}`, passageiroPorId.get(p.passengerId)?.name ?? "—", METODO_LABEL[p.method], erroDescricao(p.status), fmtDateTime(p.createdAt), p.status]);
  const header = ["Código", "Usuário", "Método", "Erro", "Data", "Status"];

  return (
    <div className="space-y-4 p-6 text-white">
      <PagamentosPageHeader
        title="Falhas e Pendências"
        subtitle="Central operacional de transações com problema."
        actions={<button onClick={() => exportarCsv("falhas-pendencias", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <PagamentosTopNav />
      <RedeVisaoBar />

      {mensagem && <div className="rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-2.5 text-sm text-blue-200">{mensagem}</div>}

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Usuário</th>
              <th className="px-4 py-3">Método</th>
              <th className="px-4 py-3">Erro</th>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhuma falha ou pendência encontrada.</td></tr>
            ) : pageItems.map((p) => (
              <tr key={p.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-mono text-xs font-semibold text-white">#{p.id.slice(0, 8).toUpperCase()}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{passageiroPorId.get(p.passengerId)?.name ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{METODO_LABEL[p.method]}</td>
                <td className="px-4 py-2.5 align-middle text-red-300">{erroDescricao(p.status)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(p.createdAt)}</td>
                <td className="px-4 py-2.5 align-middle"><PagamentoStatusBadge status={p.status} /></td>
                <td className="px-4 py-2.5 align-middle">
                  <DropdownMenu>
                    <DropdownMenuTrigger disabled={processando === p.id} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white disabled:opacity-50">
                      {processando === p.id ? <RefreshCw size={16} className="animate-spin" /> : <MoreHorizontal size={16} />}
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" sideOffset={8}>
                      <DropdownMenuItem onClick={() => void handleConsultarGateway(p)}><Server size={16} /> Consultar Gateway</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => void handleReprocessar(p)}><RefreshCw size={16} /> Reprocessar</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setVisualizandoId(p.id)}><Eye size={16} /> Visualizar</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => navigate(`/pagamentos/logs?codigo=${p.id}`)}><ScrollText size={16} /> Ver Log</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && pagamentos.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {pagamentos.length} registros</span>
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

export default FalhasPendencias;
