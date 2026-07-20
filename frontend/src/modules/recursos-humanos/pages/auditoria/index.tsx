import React, { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { auditoriaService, LogAuditoria } from "../../../../services/recursos-humanos-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDateTime } from "../../../../lib/utils";
import { RHPageHeader, RHTopNav, SectionCard, exportarCsv } from "../../components/shared";

const Auditoria: React.FC = () => {
  const rede = useRedeVisao();
  const [logs, setLogs] = useState<LogAuditoria[]>([]);
  const [loading, setLoading] = useState(true);

  const [filtroUsuario, setFiltroUsuario] = useState("");
  const [filtroFranquia, setFiltroFranquia] = useState("");
  const [filtroModulo, setFiltroModulo] = useState("");
  const [periodoInicio, setPeriodoInicio] = useState("");
  const [periodoFim, setPeriodoFim] = useState("");

  useEffect(() => {
    setLoading(true);
    auditoriaService.list(rede.tenantId).then(setLogs).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const nomeTenant = useMemo(() => new Map(rede.tenants.map((t) => [t.id, t.name])), [rede.tenants]);
  const modulos = useMemo(() => Array.from(new Set(logs.map((l) => l.modulo))).sort(), [logs]);

  const filtrados = useMemo(() => logs.filter((l) => {
    if (filtroUsuario && !l.autor.toLowerCase().includes(filtroUsuario.toLowerCase())) return false;
    if (filtroFranquia && l.tenantId !== filtroFranquia) return false;
    if (filtroModulo && l.modulo !== filtroModulo) return false;
    if (periodoInicio && l.dataHora.slice(0, 10) < periodoInicio) return false;
    if (periodoFim && l.dataHora.slice(0, 10) > periodoFim) return false;
    return true;
  }), [logs, filtroUsuario, filtroFranquia, filtroModulo, periodoInicio, periodoFim]);

  const exportar = () => {
    const header = ["Data", "Hora", "Usuário", "Ação", "Módulo", "Registro Afetado"];
    const rows = filtrados.map((l) => {
      const d = new Date(l.dataHora);
      return [d.toLocaleDateString("pt-BR"), d.toLocaleTimeString("pt-BR"), l.autor, l.acao, l.modulo, l.registroAfetado];
    });
    exportarCsv("auditoria-rh", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <RHPageHeader
        title="Auditoria"
        subtitle="Histórico completo de ações realizadas no módulo Recursos Humanos."
        actions={<button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <RHTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Usuário</label>
          <input value={filtroUsuario} onChange={(e) => setFiltroUsuario(e.target.value)} placeholder="Nome do autor..." className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-sm text-white outline-none focus:border-blue-500" />
        </div>
        {rede.isMaster && (
          <div className="space-y-1">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Franquia</label>
            <select value={filtroFranquia} onChange={(e) => setFiltroFranquia(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
              <option value="">Todas</option>
              {rede.tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
        )}
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Módulo</label>
          <select value={filtroModulo} onChange={(e) => setFiltroModulo(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {modulos.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">De</label>
          <input type="date" value={periodoInicio} onChange={(e) => setPeriodoInicio(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500" />
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Até</label>
          <input type="date" value={periodoFim} onChange={(e) => setPeriodoFim(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500" />
        </div>
      </div>

      <SectionCard title="Registros" description={`${filtrados.length} evento(s) encontrado(s).`}>
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Data / Hora</th>
                <th className="px-4 py-2.5">Usuário</th>
                <th className="px-4 py-2.5">Ação</th>
                <th className="px-4 py-2.5">Módulo</th>
                <th className="px-4 py-2.5">Registro Afetado</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-neutral-400">Nenhum registro de auditoria encontrado.</td></tr>
              ) : filtrados.map((l) => (
                <tr key={l.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 text-neutral-400">{fmtDateTime(l.dataHora)}</td>
                  <td className="px-4 py-2.5 text-white">{l.autor}</td>
                  <td className="px-4 py-2.5 text-neutral-300">{l.acao}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{l.modulo}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{l.registroAfetado}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default Auditoria;
