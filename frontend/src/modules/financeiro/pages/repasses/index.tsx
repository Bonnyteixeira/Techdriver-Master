import React, { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { listarTransacoesRede, WalletTransaction } from "../../../../services/wallets.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { FinanceiroPageHeader, FinanceiroTopNav, RepasseStatusBadge, exportarCsv, exportarExcel, exportarPdf } from "../../components/shared";

const STATUS_PARA_REPASSE: Record<WalletTransaction["status"], string> = {
  PENDENTE: "PENDENTE", CONCLUIDO: "PAGO", FALHA: "PENDENTE", CANCELADO: "PENDENTE",
};

const PAGE_SIZE = 10;

const Repasses: React.FC = () => {
  const rede = useRedeVisao();
  const [transacoes, setTransacoes] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFiltro, setStatusFiltro] = useState<WalletTransaction["status"] | "TODOS">("TODOS");
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    setLoading(true);
    listarTransacoesRede({ tenantId: rede.tenantId, type: "SAQUE", limit: 300 })
      .then((r) => setTransacoes(r.data))
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const filtradas = useMemo(
    () => transacoes.filter((t) => statusFiltro === "TODOS" || t.status === statusFiltro),
    [transacoes, statusFiltro]
  );

  const totalPago = filtradas.filter((t) => t.status === "CONCLUIDO").reduce((s, t) => s + Number(t.amount), 0);
  const totalPendente = filtradas.filter((t) => t.status === "PENDENTE").reduce((s, t) => s + Number(t.amount), 0);

  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtradas.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const franquiaNome = (tenantId: string) => rede.tenants.find((t) => t.id === tenantId)?.name ?? (rede.isMaster ? tenantId.slice(0, 8) : "Sua Franquia");

  const linhas = () => filtradas.map((t) => [franquiaNome(t.tenantId), Number(t.amount).toFixed(2), t.description ?? "—", fmtDateTime(t.createdAt), STATUS_PARA_REPASSE[t.status]]);
  const header = ["Franquia", "Valor", "Origem", "Data", "Status"];

  return (
    <div className="space-y-4 p-6 text-white">
      <FinanceiroPageHeader
        title="Repasses"
        subtitle="Controle financeiro das transferências e saques solicitados pela rede."
        actions={
          <>
            <button onClick={() => exportarCsv("repasses", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> CSV</button>
            <button onClick={() => exportarExcel("repasses", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> Excel</button>
            <button onClick={() => void exportarPdf("repasses", "Repasses", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> PDF</button>
          </>
        }
      />
      <FinanceiroTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-emerald-800/40 bg-neutral-900 px-4 py-3">
          <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Total Pago</p>
          <p className="mt-1 text-2xl font-bold text-emerald-400">{loading ? "—" : fmtBRL(totalPago)}</p>
        </div>
        <div className="rounded-xl border border-amber-800/40 bg-neutral-900 px-4 py-3">
          <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Total Pendente</p>
          <p className="mt-1 text-2xl font-bold text-amber-400">{loading ? "—" : fmtBRL(totalPendente)}</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
        <select value={statusFiltro} onChange={(e) => { setStatusFiltro(e.target.value as typeof statusFiltro); setPagina(1); }} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
          <option value="TODOS">Todos</option>
          <option value="PENDENTE">Pendente</option>
          <option value="CONCLUIDO">Pago</option>
          <option value="FALHA">Falha</option>
          <option value="CANCELADO">Cancelado</option>
        </select>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-[#3C82FF]/25 bg-neutral-950 shadow-[0_16px_40px_-28px_#3C82FF55]">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Franquia</th>
              <th className="px-4 py-3 text-right">Valor</th>
              <th className="px-4 py-3">Origem</th>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando repasses...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhum repasse encontrado.</td></tr>
            ) : pageItems.map((t) => (
              <tr key={t.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle text-white">{franquiaNome(t.tenantId)}</td>
                <td className="px-4 py-2.5 align-middle text-right font-semibold text-white">{fmtBRL(Number(t.amount))}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{t.description ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(t.createdAt)}</td>
                <td className="px-4 py-2.5 align-middle"><RepasseStatusBadge status={STATUS_PARA_REPASSE[t.status]} /></td>
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && filtradas.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {filtradas.length} repasses</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Anterior</button>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Próxima</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Repasses;
