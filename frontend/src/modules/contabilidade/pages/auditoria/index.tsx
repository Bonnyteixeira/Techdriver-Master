import React, { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { auditoriaContabilService, LogAuditoriaContabil } from "../../../../services/contabilidade-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDateTime } from "../../../../lib/utils";
import { ContabPageHeader, ContabTopNav, SectionCard, exportarCsv } from "../../components/shared";

const Auditoria: React.FC = () => {
  const rede = useRedeVisao();
  const [logs, setLogs] = useState<LogAuditoriaContabil[]>([]);
  const [loading, setLoading] = useState(true);

  const [filtroUsuario, setFiltroUsuario] = useState("");
  const [filtroEscritorio, setFiltroEscritorio] = useState("");
  const [filtroModulo, setFiltroModulo] = useState("");
  const [periodoInicio, setPeriodoInicio] = useState("");
  const [periodoFim, setPeriodoFim] = useState("");

  useEffect(() => {
    setLoading(true);
    auditoriaContabilService.list(rede.tenantId).then(setLogs).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const modulos = useMemo(() => Array.from(new Set(logs.map((l) => l.modulo))).sort(), [logs]);
  const escritorios = useMemo(() => Array.from(new Set(logs.map((l) => l.escritorio).filter(Boolean))).sort(), [logs]);

  const filtrados = useMemo(() => logs.filter((l) => {
    if (filtroUsuario && !l.autor.toLowerCase().includes(filtroUsuario.toLowerCase())) return false;
    if (filtroEscritorio && l.escritorio !== filtroEscritorio) return false;
    if (filtroModulo && l.modulo !== filtroModulo) return false;
    if (periodoInicio && l.dataHora.slice(0, 10) < periodoInicio) return false;
    if (periodoFim && l.dataHora.slice(0, 10) > periodoFim) return false;
    return true;
  }), [logs, filtroUsuario, filtroEscritorio, filtroModulo, periodoInicio, periodoFim]);

  const exportar = () => {
    const header = ["Data", "Hora", "Usuário", "Escritório", "Ação", "Módulo", "Registro"];
    const rows = filtrados.map((l) => {
      const d = new Date(l.dataHora);
      return [d.toLocaleDateString("pt-BR"), d.toLocaleTimeString("pt-BR"), l.autor, l.escritorio || "—", l.acao, l.modulo, l.registroAfetado];
    });
    exportarCsv("auditoria-contabilidade", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <ContabPageHeader
        title="Auditoria"
        subtitle="Histórico completo de ações realizadas no módulo Contabilidade."
        actions={<button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <ContabTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Usuário</label>
          <input value={filtroUsuario} onChange={(e) => setFiltroUsuario(e.target.value)} placeholder="Nome do autor..." className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-sm text-white outline-none focus:border-blue-500" />
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Escritório</label>
          <select value={filtroEscritorio} onChange={(e) => setFiltroEscritorio(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {escritorios.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
        </div>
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
                <th className="px-4 py-2.5">Escritório</th>
                <th className="px-4 py-2.5">Ação</th>
                <th className="px-4 py-2.5">Módulo</th>
                <th className="px-4 py-2.5">Registro Afetado</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-neutral-400">Nenhum registro de auditoria encontrado.</td></tr>
              ) : filtrados.map((l) => (
                <tr key={l.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 text-neutral-400">{fmtDateTime(l.dataHora)}</td>
                  <td className="px-4 py-2.5 text-white">{l.autor}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{l.escritorio || "—"}</td>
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
