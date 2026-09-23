import React, { useMemo, useState } from "react";
import { Download, ClipboardList } from "lucide-react";
import { centralAtendimentoService, Atendimento, exportarAtendimentosCsv } from "../../../../services/central-atendimento.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav, CanalBadge, STATUS_ATENDIMENTO_LABEL, TableCard } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";

type Periodo = "Todos" | "Hoje" | "7 Dias" | "30 Dias" | "90 Dias";
const PAGE_SIZE = 15;
const JANELA_DIAS: Record<Periodo, number | null> = { "Todos": null, "Hoje": 1, "7 Dias": 7, "30 Dias": 30, "90 Dias": 90 };

function isoDaysAgo(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString();
}

const HistoricoAtendimentos: React.FC = () => {
  const rede = useRedeVisao();
  const [rows, setRows] = useState<Atendimento[]>([]);
  const [total, setTotal] = useState(0);

  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");
  const [clienteFiltro, setClienteFiltro] = useState("");
  const [telefoneFiltro, setTelefoneFiltro] = useState("");
  const [pagina, setPagina] = useState(1);

  // Filtro/franquia novos sempre voltam para a página 1 — ajuste no próprio render,
  // antes da busca, em vez de um effect que buscava a página velha primeiro.
  const escopoFiltros = JSON.stringify([periodo, clienteFiltro, telefoneFiltro, rede.tenantId]);
  const [escopoPaginado, setEscopoPaginado] = useState(escopoFiltros);
  if (escopoPaginado !== escopoFiltros) {
    setEscopoPaginado(escopoFiltros);
    setPagina(1);
  }

  const { loading } = useCarregamento(() => {
    const dias = JANELA_DIAS[periodo];
    return centralAtendimentoService
      .listarAtendimentos({
        tenantId: rede.tenantId,
        clienteNome: clienteFiltro.trim() || undefined,
        clienteTelefone: telefoneFiltro.trim() || undefined,
        dataInicial: dias != null ? isoDaysAgo(dias) : undefined,
        page: pagina,
        limit: PAGE_SIZE,
      })
      .then((r) => { setRows(r.data); setTotal(r.meta.total); });
  }, [rede.tenantId, periodo, clienteFiltro, telefoneFiltro, pagina]);

  const totalPaginas = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const statusDe = (a: Atendimento): string => {
    if (a.corridaStatus) return STATUS_ATENDIMENTO_LABEL[a.corridaStatus];
    if (a.tipoDestino === "AGENDAMENTO") return "Agendada";
    return a.status === "CANCELADO" ? "Cancelado" : "—";
  };

  const deltaValor = (a: Atendimento): number | null => {
    if (a.valorFaturado == null || !a.valorEstimado) return null;
    return a.valorFaturado - a.valorEstimado;
  };

  const janelaFiltro = useMemo(() => {
    const dias = JANELA_DIAS[periodo];
    return { dataInicial: dias != null ? isoDaysAgo(dias) : undefined };
  }, [periodo]);

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralAtendimentoPageHeader
        icon={<ClipboardList size={20} />}
        title="Histórico de Atendimentos"
        subtitle="Registro completo de todas as solicitações da Central."
        actions={
          <button
            onClick={() => void exportarAtendimentosCsv("atendimentos", { tenantId: rede.tenantId, ...janelaFiltro })}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"
          >
            <Download size={15} /> Exportar
          </button>
        }
      />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-nowrap items-end gap-2 overflow-x-auto">
          <div className="w-28 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Período</label>
            <select value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              {(["Todos", "Hoje", "7 Dias", "30 Dias", "90 Dias"] as Periodo[]).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="w-40 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Cliente</label>
            <input value={clienteFiltro} onChange={(e) => setClienteFiltro(e.target.value)} placeholder="Nome..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
          </div>
          <div className="w-40 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Telefone</label>
            <input value={telefoneFiltro} onChange={(e) => setTelefoneFiltro(e.target.value)} placeholder="Dígitos..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
          </div>
        </div>
      </div>

      <TableCard>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Operador</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Telefone</th>
                <th className="px-4 py-3">Canal</th>
                <th className="px-4 py-3">Corrida</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Estimado</th>
                <th className="px-4 py-3 text-right">Faturado</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-neutral-500">Carregando histórico...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-neutral-400">Nenhum atendimento encontrado.</td></tr>
              ) : rows.map((a) => {
                const delta = deltaValor(a);
                return (
                  <tr key={a.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                    <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(a.criadoEm)}</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-300">{a.operadorNome ?? "—"}</td>
                    <td className="px-4 py-2.5 align-middle font-semibold text-white">{a.clienteNome}</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-400">{a.clienteTelefone}</td>
                    <td className="px-4 py-2.5 align-middle"><CanalBadge canal={a.canal} /></td>
                    <td className="px-4 py-2.5 align-middle font-mono text-xs text-neutral-400">#{a.corridaId.slice(0, 8).toUpperCase()}</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-300">{statusDe(a)}</td>
                    <td className="px-4 py-2.5 align-middle text-right text-neutral-300">{fmtBRL(a.valorEstimado)}</td>
                    <td className="px-4 py-2.5 align-middle text-right text-white">
                      {a.valorFaturado != null ? fmtBRL(a.valorFaturado) : "—"}
                      {delta != null && Math.abs(delta) >= 0.01 && (
                        <span className={`ml-1.5 text-[11px] ${delta > 0 ? "text-amber-400" : "text-emerald-400"}`}>
                          ({delta > 0 ? "+" : ""}{fmtBRL(delta)})
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!loading && total > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {pagina} de {totalPaginas} · {total} atendimentos</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={pagina === 1} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Anterior</button>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={pagina >= totalPaginas} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Próxima</button>
            </div>
          </div>
        )}
      </TableCard>
    </div>
  );
};

export default HistoricoAtendimentos;
