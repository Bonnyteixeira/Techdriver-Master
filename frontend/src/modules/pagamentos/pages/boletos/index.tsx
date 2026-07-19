import React, { useEffect, useMemo, useState } from "react";
import { Download, FileText, CheckCircle2, AlertTriangle, XCircle, Info } from "lucide-react";
import { listarPassageiros } from "../../../../services/passageiros.service";
import { gerarBoletos, Boleto, StatusBoleto } from "../../../../services/pagamentos-mock.service";
import { fmtBRL, fmtDate } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { PagamentosPageHeader, PagamentosTopNav, StatTile, BoletoStatusBadge, exportarCsv } from "../../components/shared";

const PAGE_SIZE = 10;

const Boletos: React.FC = () => {
  const rede = useRedeVisao();
  const [boletos, setBoletos] = useState<Boleto[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFiltro, setStatusFiltro] = useState<StatusBoleto | "TODOS">("TODOS");
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    setLoading(true);
    listarPassageiros({ tenantId: rede.tenantId, limit: 300 })
      .then((r) => setBoletos(gerarBoletos(r.data.map((p) => ({ id: p.id, name: p.name, tenantId: p.tenantId })), 60)))
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const filtrados = useMemo(() => boletos.filter((b) => statusFiltro === "TODOS" || b.status === statusFiltro), [boletos, statusFiltro]);

  const emitidos = boletos.filter((b) => b.status === "EMITIDO").length;
  const pagos = boletos.filter((b) => b.status === "PAGO").length;
  const vencidos = boletos.filter((b) => b.status === "VENCIDO").length;
  const cancelados = boletos.filter((b) => b.status === "CANCELADO").length;

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const linhas = () => filtrados.map((b) => [b.codigo, b.usuarioNome, b.valor.toFixed(2), fmtDate(b.vencimento), b.status]);
  const header = ["Código", "Usuário", "Valor", "Vencimento", "Status"];

  return (
    <div className="space-y-4 p-6 text-white">
      <PagamentosPageHeader
        title="Boletos"
        subtitle="Emissão e acompanhamento de boletos bancários."
        actions={<button onClick={() => exportarCsv("boletos", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <PagamentosTopNav />
      <RedeVisaoBar />

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-3 text-xs text-blue-200">
        <Info size={15} className="mt-0.5 shrink-0" />
        <p>Tela ilustrativa — o gateway de pagamento integrado (Asaas) ainda não tem boleto habilitado como método na plataforma; estes dados são simulados para fins de demonstração do fluxo operacional.</p>
      </div>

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
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando boletos...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhum boleto encontrado.</td></tr>
            ) : pageItems.map((b) => (
              <tr key={b.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-mono text-xs font-semibold text-white">{b.codigo}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{b.usuarioNome}</td>
                <td className="px-4 py-2.5 align-middle text-right text-white">{fmtBRL(b.valor)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDate(b.vencimento)}</td>
                <td className="px-4 py-2.5 align-middle"><BoletoStatusBadge status={b.status} /></td>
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
