import React, { useEffect, useMemo, useState } from "react";
import { Download, Info, Undo2 } from "lucide-react";
import { listarPagamentos, Payment, estornarPagamento } from "../../../../services/payments.service";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { PagamentosPageHeader, PagamentosTopNav, SectionCard, METODO_LABEL, MotivoDialog, exportarCsv } from "../../components/shared";

type Periodo = "Todos" | "Hoje" | "7 Dias" | "30 Dias" | "90 Dias";
const PAGE_SIZE = 10;
const ELEGIVEIS_PAGE_SIZE = 8;

const Reembolsos: React.FC = () => {
  const rede = useRedeVisao();
  const [pagamentos, setPagamentos] = useState<Payment[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [loading, setLoading] = useState(true);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [solicitandoId, setSolicitandoId] = useState<string | null>(null);

  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");
  const [usuarioFiltro, setUsuarioFiltro] = useState("TODOS");
  const [metodoFiltro, setMetodoFiltro] = useState<Payment["method"] | "TODOS">("TODOS");
  const [pagina, setPagina] = useState(1);
  const [paginaElegiveis, setPaginaElegiveis] = useState(1);

  const carregar = () => {
    setLoading(true);
    Promise.all([
      listarPagamentos({ tenantId: rede.tenantId, limit: 500 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 300 }),
    ]).then(([p, u]) => { setPagamentos(p.data); setPassageiros(u.data); }).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const passageiroPorId = useMemo(() => new Map(passageiros.map((p) => [p.id, p])), [passageiros]);

  const elegiveis = useMemo(() => pagamentos.filter((p) => p.status === "APROVADO"), [pagamentos]);
  const totalPaginasElegiveis = Math.max(1, Math.ceil(elegiveis.length / ELEGIVEIS_PAGE_SIZE));
  const paginaElegiveisSegura = Math.min(paginaElegiveis, totalPaginasElegiveis);
  const elegiveisPageItems = elegiveis.slice((paginaElegiveisSegura - 1) * ELEGIVEIS_PAGE_SIZE, paginaElegiveisSegura * ELEGIVEIS_PAGE_SIZE);

  const concluidos = useMemo(() => {
    const agora = new Date();
    const limiteDias: Record<Periodo, number | null> = { "Todos": null, "Hoje": 1, "7 Dias": 7, "30 Dias": 30, "90 Dias": 90 };
    return pagamentos.filter((p) => {
      if (p.status !== "ESTORNADO") return false;
      if (usuarioFiltro !== "TODOS" && p.passengerId !== usuarioFiltro) return false;
      if (metodoFiltro !== "TODOS" && p.method !== metodoFiltro) return false;
      const dias = limiteDias[periodo];
      if (dias != null) {
        const limite = new Date(agora); limite.setDate(agora.getDate() - dias);
        if (new Date(p.updatedAt) < limite) return false;
      }
      return true;
    });
  }, [pagamentos, periodo, usuarioFiltro, metodoFiltro]);

  const totalPaginas = Math.max(1, Math.ceil(concluidos.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = concluidos.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const solicitarReembolso = async (motivo: string) => {
    if (!solicitandoId) return;
    try {
      await estornarPagamento(solicitandoId, motivo);
      setMensagem("Reembolso processado com sucesso.");
      carregar();
    } catch {
      setMensagem("Não foi possível processar o reembolso agora.");
    } finally {
      setTimeout(() => setMensagem(null), 4000);
    }
  };

  const linhas = () => concluidos.map((p) => [`#${p.id.slice(0, 8).toUpperCase()}`, passageiroPorId.get(p.passengerId)?.name ?? "—", Number(p.amount).toFixed(2), p.refundReason ?? "—", fmtDateTime(p.updatedAt), "Concluído"]);
  const header = ["Solicitação", "Usuário", "Valor", "Motivo", "Data", "Status"];

  return (
    <div className="space-y-4 p-6 text-white">
      <PagamentosPageHeader
        title="Reembolsos"
        subtitle="Central de devoluções e estornos da plataforma."
        actions={<button onClick={() => exportarCsv("reembolsos", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <PagamentosTopNav />
      <RedeVisaoBar />

      {mensagem && <div className="rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-2.5 text-sm text-blue-200">{mensagem}</div>}

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-3 text-xs text-blue-200">
        <Info size={15} className="mt-0.5 shrink-0" />
        <p>O reembolso é processado imediatamente pelo gateway assim que solicitado — não há fila de análise manual (Em Análise/Recusado) no backend atual.</p>
      </div>

      <SectionCard title="Elegíveis para Reembolso" description="Pagamentos aprovados que podem ser estornados." accent="#FBBF24">
        {loading ? (
          <p className="py-4 text-center text-sm text-neutral-500">Carregando...</p>
        ) : elegiveis.length === 0 ? (
          <p className="py-4 text-center text-sm text-neutral-400">Nenhum pagamento elegível no momento.</p>
        ) : (
          <>
            <div className="space-y-2">
              {elegiveisPageItems.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 py-2.5">
                  <div>
                    <p className="font-mono text-xs text-neutral-400">#{p.id.slice(0, 8).toUpperCase()}</p>
                    <p className="text-sm text-white">{passageiroPorId.get(p.passengerId)?.name ?? "—"} · {fmtBRL(Number(p.amount))}</p>
                  </div>
                  <button onClick={() => setSolicitandoId(p.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-amber-800/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20">
                    <Undo2 size={13} /> Solicitar Reembolso
                  </button>
                </div>
              ))}
            </div>

            {totalPaginasElegiveis > 1 && (
              <div className="mt-3 flex items-center justify-between text-xs text-neutral-400">
                <span>Página {paginaElegiveisSegura} de {totalPaginasElegiveis} · {elegiveis.length} elegíveis</span>
                <div className="flex gap-1.5">
                  <button onClick={() => setPaginaElegiveis((p) => Math.max(1, p - 1))} disabled={paginaElegiveisSegura === 1} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Anterior</button>
                  <button onClick={() => setPaginaElegiveis((p) => Math.min(totalPaginasElegiveis, p + 1))} disabled={paginaElegiveisSegura === totalPaginasElegiveis} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Próxima</button>
                </div>
              </div>
            )}
          </>
        )}
      </SectionCard>

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-nowrap items-end gap-2 overflow-x-auto">
          <div className="w-28 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Período</label>
            <select value={periodo} onChange={(e) => { setPeriodo(e.target.value as Periodo); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              {(["Todos", "Hoje", "7 Dias", "30 Dias", "90 Dias"] as Periodo[]).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="w-36 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Usuário</label>
            <select value={usuarioFiltro} onChange={(e) => { setUsuarioFiltro(e.target.value); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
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
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Solicitação</th>
              <th className="px-4 py-3">Usuário</th>
              <th className="px-4 py-3 text-right">Valor</th>
              <th className="px-4 py-3">Motivo</th>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando reembolsos...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhum reembolso encontrado.</td></tr>
            ) : pageItems.map((p) => (
              <tr key={p.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-mono text-xs font-semibold text-white">#{p.id.slice(0, 8).toUpperCase()}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{passageiroPorId.get(p.passengerId)?.name ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-right text-white">{fmtBRL(Number(p.amount))}</td>
                <td className="px-4 py-2.5 align-middle max-w-[220px] truncate text-neutral-400" title={p.refundReason ?? undefined}>{p.refundReason ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(p.updatedAt)}</td>
                <td className="px-4 py-2.5 align-middle"><span className="inline-flex rounded-full border border-emerald-800/40 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">Concluído</span></td>
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && concluidos.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {concluidos.length} reembolsos</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Anterior</button>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Próxima</button>
            </div>
          </div>
        )}
      </div>

      <MotivoDialog
        open={!!solicitandoId}
        onOpenChange={(o) => !o && setSolicitandoId(null)}
        title="Solicitar Reembolso"
        description="Este pagamento será estornado imediatamente pelo gateway."
        confirmLabel="Confirmar Reembolso"
        destructive
        onConfirm={solicitarReembolso}
      />
    </div>
  );
};

export default Reembolsos;
