import React, { useEffect, useMemo, useState } from "react";
import { Download, CheckCircle2, Clock3, XCircle, AlertTriangle } from "lucide-react";
import { listarPagamentos, Payment } from "../../../../services/payments.service";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { PagamentosPageHeader, PagamentosTopNav, StatTile, PixStatusBadge, derivarStatusPix, exportarCsv, StatusPix } from "../../components/shared";

const PAGE_SIZE = 10;

const Pix: React.FC = () => {
  const rede = useRedeVisao();
  const [pagamentos, setPagamentos] = useState<Payment[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFiltro, setStatusFiltro] = useState<StatusPix | "TODOS">("TODOS");
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarPagamentos({ tenantId: rede.tenantId, limit: 500 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 300 }),
    ]).then(([p, u]) => {
      setPagamentos(p.data.filter((x) => x.method === "PIX"));
      setPassageiros(u.data);
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const passageiroPorId = useMemo(() => new Map(passageiros.map((p) => [p.id, p])), [passageiros]);

  const recebidos = pagamentos.filter((p) => p.status === "APROVADO").length;
  const pendentes = pagamentos.filter((p) => p.status === "PENDENTE" || p.status === "PROCESSANDO").length;
  const cancelados = pagamentos.filter((p) => p.status === "CANCELADO").length;
  const falhados = pagamentos.filter((p) => p.status === "RECUSADO").length;

  const filtrados = useMemo(
    () => pagamentos.filter((p) => statusFiltro === "TODOS" || derivarStatusPix(p.status, p.createdAt) === statusFiltro),
    [pagamentos, statusFiltro]
  );

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const linhas = () => filtrados.map((p) => [`#${p.id.slice(0, 8).toUpperCase()}`, passageiroPorId.get(p.passengerId)?.name ?? "—", Number(p.amount).toFixed(2), fmtDateTime(p.createdAt), derivarStatusPix(p.status, p.createdAt)]);
  const header = ["Código", "Usuário", "Valor", "Data", "Status"];

  return (
    <div className="space-y-4 p-6 text-white">
      <PagamentosPageHeader
        title="PIX"
        subtitle="Central exclusiva para pagamentos via PIX."
        helpKey="pagamentos.pix"
        actions={<button onClick={() => exportarCsv("pix", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <PagamentosTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<CheckCircle2 size={18} />} label="PIX Recebidos" value={loading ? "—" : recebidos} accent="text-emerald-400" />
        <StatTile icon={<Clock3 size={18} />} label="PIX Pendentes" value={loading ? "—" : pendentes} accent="text-blue-400" />
        <StatTile icon={<XCircle size={18} />} label="PIX Cancelados" value={loading ? "—" : cancelados} accent="text-neutral-400" />
        <StatTile icon={<AlertTriangle size={18} />} label="PIX Falhados" value={loading ? "—" : falhados} accent="text-red-400" />
      </div>

      <div className="flex items-center gap-2">
        <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
        <select value={statusFiltro} onChange={(e) => { setStatusFiltro(e.target.value as typeof statusFiltro); setPagina(1); }} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs text-white outline-none focus:border-blue-500">
          <option value="TODOS">Todos</option>
          <option value="AGUARDANDO">Aguardando</option>
          <option value="PAGO">Pago</option>
          <option value="EXPIRADO">Expirado</option>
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
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando PIX...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhum PIX encontrado.</td></tr>
            ) : pageItems.map((p) => (
              <tr key={p.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-mono text-xs font-semibold text-white">#{p.id.slice(0, 8).toUpperCase()}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{passageiroPorId.get(p.passengerId)?.name ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-right text-white">{fmtBRL(Number(p.amount))}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(p.createdAt)}</td>
                <td className="px-4 py-2.5 align-middle"><PixStatusBadge status={derivarStatusPix(p.status, p.createdAt)} /></td>
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && filtrados.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} PIX</span>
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

export default Pix;
