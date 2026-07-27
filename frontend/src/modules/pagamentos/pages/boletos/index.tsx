import React, { useEffect, useMemo, useState } from "react";
import { Download, FileText, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { listarPagamentos, Payment } from "../../../../services/payments.service";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { fmtBRL, fmtDate } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { PagamentosPageHeader, PagamentosTopNav, StatTile, BoletoStatusBadge, exportarCsv } from "../../components/shared";

const PAGE_SIZE = 10;

type StatusBoleto = "EMITIDO" | "PAGO" | "VENCIDO" | "CANCELADO";

function statusBoleto(p: Payment): StatusBoleto {
  if (p.status === "APROVADO") return "PAGO";
  if (p.status === "CANCELADO" || p.status === "RECUSADO" || p.status === "ESTORNADO") return "CANCELADO";
  if (p.boletoVencimento && new Date(p.boletoVencimento) < new Date()) return "VENCIDO";
  return "EMITIDO";
}

const Boletos: React.FC = () => {
  const rede = useRedeVisao();
  const [boletos, setBoletos] = useState<Payment[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFiltro, setStatusFiltro] = useState<StatusBoleto | "TODOS">("TODOS");
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarPagamentos({ tenantId: rede.tenantId, method: "BOLETO", limit: 300 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 300 }),
    ]).then(([p, u]) => { setBoletos(p.data); setPassageiros(u.data); })
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const passageiroPorId = useMemo(() => new Map(passageiros.map((p) => [p.id, p])), [passageiros]);

  const filtrados = useMemo(() => boletos.filter((b) => statusFiltro === "TODOS" || statusBoleto(b) === statusFiltro), [boletos, statusFiltro]);

  const emitidos = boletos.filter((b) => statusBoleto(b) === "EMITIDO").length;
  const pagos = boletos.filter((b) => statusBoleto(b) === "PAGO").length;
  const vencidos = boletos.filter((b) => statusBoleto(b) === "VENCIDO").length;
  const cancelados = boletos.filter((b) => statusBoleto(b) === "CANCELADO").length;

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const linhas = () => filtrados.map((b) => [
    `#${b.id.slice(0, 8).toUpperCase()}`, passageiroPorId.get(b.passengerId)?.name ?? "—",
    Number(b.amount).toFixed(2), b.boletoVencimento ? fmtDate(b.boletoVencimento) : "—", statusBoleto(b),
  ]);
  const header = ["Código", "Usuário", "Valor", "Vencimento", "Status"];

  return (
    <div className="space-y-4 p-6 text-white">
      <PagamentosPageHeader
        title="Boletos"
        subtitle="Emissão e acompanhamento de boletos bancários (Asaas)."
        actions={<button onClick={() => exportarCsv("boletos", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <PagamentosTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<FileText size={18} />} label="Emitidos" value={loading ? "—" : emitidos} accent="text-blue-400" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Pagos" value={loading ? "—" : pagos} accent="text-emerald-400" />
        <StatTile icon={<AlertTriangle size={18} />} label="Vencidos" value={loading ? "—" : vencidos} accent="text-red-400" />
        <StatTile icon={<XCircle size={18} />} label="Cancelados" value={loading ? "—" : cancelados} accent="text-neutral-400" />
      </div>

      <div className="flex items-center gap-2">
        <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
        <select value={statusFiltro} onChange={(e) => { setStatusFiltro(e.target.value as typeof statusFiltro); setPagina(1); }} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
          <option value="TODOS">Todos</option>
          <option value="EMITIDO">Emitido</option>
          <option value="PAGO">Pago</option>
          <option value="VENCIDO">Vencido</option>
          <option value="CANCELADO">Cancelado</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Usuário</th>
              <th className="px-4 py-3 text-right">Valor</th>
              <th className="px-4 py-3">Vencimento</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Boleto</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando boletos...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhum boleto encontrado.</td></tr>
            ) : pageItems.map((b) => (
              <tr key={b.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-mono text-xs font-semibold text-white">#{b.id.slice(0, 8).toUpperCase()}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{passageiroPorId.get(b.passengerId)?.name ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-right text-white">{fmtBRL(Number(b.amount))}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{b.boletoVencimento ? fmtDate(b.boletoVencimento) : "—"}</td>
                <td className="px-4 py-2.5 align-middle"><BoletoStatusBadge status={statusBoleto(b)} /></td>
                <td className="px-4 py-2.5 align-middle">
                  {b.boletoUrl ? <a href={b.boletoUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-[#3C82FF] hover:underline">Abrir</a> : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && filtrados.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} boletos</span>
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

export default Boletos;
