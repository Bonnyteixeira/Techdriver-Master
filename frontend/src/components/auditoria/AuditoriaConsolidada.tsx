import React, { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { listAuditLogs, AuditLogEntry } from "../../services/audit-logs.service";
import api from "../../services/api";
import { fmtDateTime } from "../../lib/utils";
import { useAuth } from "../../contexts/AuthContext";
import { CardGlow } from "../ui/card-glow";
import { exportarCsv } from "../../utils/csv-export.util";

// GET /users só é permitido pra papéis Matriz (MASTER_ADMIN/SUPER_ADMIN/
// SUPPORT_ADMIN) — ver backend/src/users/users.controller.ts. Espelhado aqui
// pra nunca disparar uma requisição fadada ao 403 pra quem não tem acesso.
const PAPEIS_COM_ACESSO_USERS = ["MASTER_ADMIN", "SUPER_ADMIN", "SUPPORT_ADMIN"];

export interface AuditoriaConsolidadaProps {
  /** Tenant a filtrar. Omitido = todos os tenants (visão Matriz). */
  tenantId?: string;
  /** Valor de `resource` gravado pelo backend (ex: "corporate", "marketing"). Omitido = todos os módulos (uso do painel de franquia). */
  resource?: string;
  /** Tradução de `action` (ex: "CONTRACT_CRIACAO") para um rótulo amigável. */
  actionLabels?: Record<string, string> | ((action: string) => string);
  /** Prefixo de `action` → nome do módulo, usado no filtro "Módulo". */
  moduloPorPrefixo?: [string, string][];
  defaultModuloLabel?: string;
  /** Resolve o nome legível de um `resourceId` (ex: id do serviço → nome do serviço). */
  resolveResourceName?: (resourceId: string) => string | undefined;
  exportFileName: string;
  emptyMessage?: string;
  showIp?: boolean;
  limit?: number;
  /** Cor de destaque (CardGlow) na barra de filtros. Omitido = visual neutro. */
  accent?: string;
}

/**
 * Componente único de trilha de auditoria (Fase 2 item 6 do ROADMAP), consumindo
 * /audit-logs real. Substitui os adapters duplicados que cada módulo mantinha
 * (fetch + filtro client-side + tradução de rótulo + tabela, quase idênticos).
 */
const AuditoriaConsolidada: React.FC<AuditoriaConsolidadaProps> = ({
  tenantId,
  resource,
  actionLabels,
  moduloPorPrefixo,
  defaultModuloLabel = "Geral",
  resolveResourceName,
  exportFileName,
  emptyMessage = "Nenhum registro de auditoria encontrado.",
  showIp = false,
  limit = 200,
  accent,
}) => {
  const { user } = useAuth();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [nomesPorId, setNomesPorId] = useState<Record<string, string>>({});

  const [filtroAutor, setFiltroAutor] = useState("");
  const [filtroModulo, setFiltroModulo] = useState("");
  const [filtroAcao, setFiltroAcao] = useState("");
  const [periodoInicio, setPeriodoInicio] = useState("");
  const [periodoFim, setPeriodoFim] = useState("");

  useEffect(() => {
    setLoading(true);
    listAuditLogs({ tenantId, resource, limit })
      .then((r) => setLogs(r.data ?? []))
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  }, [tenantId, resource, limit]);

  // Resolução de userId → nome é best-effort: papéis restritos a um tenant
  // (TENANT_ADMIN, FRANCHISEE, MANAGER) não têm acesso a GET /users — antes
  // a chamada era disparada de qualquer forma e o 403 apenas silenciado,
  // gerando ruído real no console (achado do E2E de navegador). Agora nem
  // dispara: verifica o papel no cliente antes, coluna Autor mostra o id
  // cru diretamente pra quem não tem acesso, sem requisição fadada ao erro.
  useEffect(() => {
    if (!user?.role || !PAPEIS_COM_ACESSO_USERS.includes(user.role)) return;
    let cancelado = false;
    api
      .get("/users", { params: { tenantId, limit: 200 } })
      .then(({ data }) => {
        if (cancelado) return;
        const mapa: Record<string, string> = {};
        for (const u of data.data ?? []) mapa[u.id] = u.name;
        setNomesPorId(mapa);
      })
      .catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [tenantId, user?.role]);

  const acaoLabel = (action: string): string => {
    if (typeof actionLabels === "function") return actionLabels(action);
    return actionLabels?.[action] ?? action;
  };
  const moduloLabel = (action: string): string => moduloPorPrefixo?.find(([p]) => action.startsWith(p))?.[1] ?? defaultModuloLabel;
  const autorLabel = (l: AuditLogEntry): string => (l.userId && nomesPorId[l.userId]) || l.userId || "—";
  const registroLabel = (l: AuditLogEntry): string => (l.resourceId && resolveResourceName?.(l.resourceId)) || l.resourceId || "—";

  const modulos = useMemo(
    () => (moduloPorPrefixo ? Array.from(new Set(logs.map((l) => moduloLabel(l.action)))).sort() : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [logs, moduloPorPrefixo],
  );
  const acoes = useMemo(() => Array.from(new Set(logs.map((l) => l.action))).sort(), [logs]);

  const filtrados = useMemo(
    () =>
      logs.filter((l) => {
        if (filtroAutor && !autorLabel(l).toLowerCase().includes(filtroAutor.toLowerCase())) return false;
        if (filtroModulo && moduloLabel(l.action) !== filtroModulo) return false;
        if (filtroAcao && l.action !== filtroAcao) return false;
        if (periodoInicio && l.createdAt.slice(0, 10) < periodoInicio) return false;
        if (periodoFim && l.createdAt.slice(0, 10) > periodoFim) return false;
        return true;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [logs, filtroAutor, filtroModulo, filtroAcao, periodoInicio, periodoFim, nomesPorId],
  );

  const exportar = () => {
    const header = showIp ? ["Data", "Hora", "Autor", "Ação", "Módulo", "Registro", "IP"] : ["Data", "Hora", "Autor", "Ação", "Módulo", "Registro"];
    const rows = filtrados.map((l) => {
      const d = new Date(l.createdAt);
      const base = [d.toLocaleDateString("pt-BR"), d.toLocaleTimeString("pt-BR"), autorLabel(l), acaoLabel(l.action), moduloLabel(l.action), registroLabel(l)];
      return showIp ? [...base, l.ip ?? "—"] : base;
    });
    exportarCsv(exportFileName, header, rows);
  };

  const colSpan = showIp ? 6 : 5;

  return (
    <div className="space-y-4">
      <div
        className={`relative flex flex-wrap items-end gap-2.5 overflow-hidden rounded-xl border p-3.5 ${accent ? "border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" : "border-neutral-800 bg-neutral-900"}`}
        style={accent ? { boxShadow: `0 14px 34px -22px ${accent}55` } : undefined}
      >
        {accent && <CardGlow accent={accent} />}
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Autor</label>
          <input
            value={filtroAutor}
            onChange={(e) => setFiltroAutor(e.target.value)}
            placeholder="Nome do autor..."
            className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-sm text-white outline-none focus:border-blue-500"
          />
        </div>
        {moduloPorPrefixo && (
          <div className="space-y-1">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Módulo</label>
            <select
              value={filtroModulo}
              onChange={(e) => setFiltroModulo(e.target.value)}
              className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
            >
              <option value="">Todos</option>
              {modulos.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Ação</label>
          <select
            value={filtroAcao}
            onChange={(e) => setFiltroAcao(e.target.value)}
            className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
          >
            <option value="">Todas</option>
            {acoes.map((a) => (
              <option key={a} value={a}>
                {acaoLabel(a)}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">De</label>
          <input
            type="date"
            value={periodoInicio}
            onChange={(e) => setPeriodoInicio(e.target.value)}
            className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Até</label>
          <input
            type="date"
            value={periodoFim}
            onChange={(e) => setPeriodoFim(e.target.value)}
            className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
          />
        </div>
        <button
          onClick={exportar}
          className="ml-auto inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"
        >
          <Download size={15} /> Exportar
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-neutral-800">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-2.5">Data / Hora</th>
              <th className="px-4 py-2.5">Autor</th>
              <th className="px-4 py-2.5">Ação</th>
              <th className="px-4 py-2.5">Módulo</th>
              <th className="px-4 py-2.5">Registro Afetado</th>
              {showIp && <th className="px-4 py-2.5">IP</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={colSpan} className="px-4 py-8 text-center text-neutral-500">
                  Carregando...
                </td>
              </tr>
            ) : filtrados.length === 0 ? (
              <tr>
                <td colSpan={colSpan} className="px-4 py-8 text-center text-neutral-400">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              filtrados.map((l) => (
                <tr key={l.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 text-neutral-400">{fmtDateTime(l.createdAt)}</td>
                  <td className="px-4 py-2.5 text-white">{autorLabel(l)}</td>
                  <td className="px-4 py-2.5 text-neutral-300">{acaoLabel(l.action)}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{moduloLabel(l.action)}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{registroLabel(l)}</td>
                  {showIp && <td className="px-4 py-2.5 text-neutral-600">{l.ip ?? "—"}</td>}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-neutral-500">{filtrados.length} evento(s) encontrado(s).</p>
    </div>
  );
};

export default AuditoriaConsolidada;
