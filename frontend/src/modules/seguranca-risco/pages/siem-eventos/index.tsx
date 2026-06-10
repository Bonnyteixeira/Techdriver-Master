import { useState } from "react";
import { ArrowLeft, Shield, AlertTriangle, Info, XCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";

type SiemAction   = "LOGIN_SUCCESS" | "LOGIN_FAILED" | "MFA_SUCCESS" | "MFA_FAILED" | "PASSWORD_CHANGED" | "PAYMENT_PROCESSED" | "ADMIN_ACTION" | "TENANT_BLOCKED" | "SUSPICIOUS_ACTIVITY";
type SiemSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

interface SiemEvento {
  id: string;
  action: SiemAction;
  severity: SiemSeverity;
  tenantId: string;
  userId: string;
  ip: string;
  createdAt: string;
}

const eventos: SiemEvento[] = [
  { id: "SE-001", action: "LOGIN_FAILED",      severity: "MEDIUM",   tenantId: "tenant-abc", userId: "usr-210",  ip: "187.32.11.4",  createdAt: "10/06/2026 08:14" },
  { id: "SE-002", action: "SUSPICIOUS_ACTIVITY",severity: "HIGH",    tenantId: "tenant-abc", userId: "usr-415",  ip: "45.230.88.12", createdAt: "10/06/2026 07:50" },
  { id: "SE-003", action: "LOGIN_SUCCESS",      severity: "LOW",      tenantId: "tenant-xyz", userId: "usr-100",  ip: "192.168.1.1",  createdAt: "10/06/2026 07:30" },
  { id: "SE-004", action: "TENANT_BLOCKED",     severity: "HIGH",     tenantId: "tenant-old", userId: "usr-001",  ip: "—",            createdAt: "09/06/2026 23:10" },
  { id: "SE-005", action: "MFA_FAILED",         severity: "MEDIUM",   tenantId: "tenant-abc", userId: "usr-310",  ip: "201.80.44.7",  createdAt: "09/06/2026 18:45" },
  { id: "SE-006", action: "PAYMENT_PROCESSED",  severity: "LOW",      tenantId: "tenant-xyz", userId: "usr-500",  ip: "10.0.0.1",     createdAt: "09/06/2026 15:20" },
  { id: "SE-007", action: "ADMIN_ACTION",       severity: "LOW",      tenantId: "tenant-abc", userId: "usr-001",  ip: "10.0.0.5",     createdAt: "09/06/2026 12:00" },
  { id: "SE-008", action: "PASSWORD_CHANGED",   severity: "LOW",      tenantId: "tenant-xyz", userId: "usr-200",  ip: "192.168.2.5",  createdAt: "08/06/2026 09:00" },
];

const severityConfig: Record<SiemSeverity, string> = {
  LOW:      "text-emerald-400 bg-emerald-900/30 border-emerald-800/50",
  MEDIUM:   "text-amber-400 bg-amber-900/30 border-amber-800/50",
  HIGH:     "text-red-400 bg-red-900/30 border-red-800/50",
  CRITICAL: "text-fuchsia-400 bg-fuchsia-900/30 border-fuchsia-800/50",
};

const SiemEventos = () => {
  const navigate = useNavigate();
  const [filtroSeverity, setFiltroSeverity] = useState<SiemSeverity | "">("");
  const [filtroAction,   setFiltroAction]   = useState<SiemAction | "">("");

  const filtrados = eventos
    .filter((e) => !filtroSeverity || e.severity === filtroSeverity)
    .filter((e) => !filtroAction   || e.action   === filtroAction);

  const high     = eventos.filter((e) => e.severity === "HIGH" || e.severity === "CRITICAL").length;
  const failed   = eventos.filter((e) => e.action === "LOGIN_FAILED" || e.action === "MFA_FAILED").length;
  const suspicious = eventos.filter((e) => e.action === "SUSPICIOUS_ACTIVITY").length;

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Eventos SIEM</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Registro de eventos de segurança — MASTER_ADMIN / SUPER_ADMIN / AUDITOR_ADMIN. (doc/10 §SIEM)
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-red-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">High / Critical</p>
          <p className="text-3xl font-bold text-red-400">{high}</p>
          <p className="text-xs text-neutral-500 mt-1">Eventos de alta severidade</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Falhas de Autenticação</p>
          <p className="text-3xl font-bold text-amber-400">{failed}</p>
          <p className="text-xs text-neutral-500 mt-1">LOGIN_FAILED + MFA_FAILED</p>
        </div>
        <div className="bg-neutral-900 border border-fuchsia-900/50 rounded-xl p-4">
          <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium mb-1">Atividade Suspeita</p>
          <p className="text-3xl font-bold text-fuchsia-400">{suspicious}</p>
          <p className="text-xs text-neutral-500 mt-1">SUSPICIOUS_ACTIVITY</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xs text-neutral-400">Severidade:</span>
          {(["", "LOW", "MEDIUM", "HIGH", "CRITICAL"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setFiltroSeverity(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                filtroSeverity === s
                  ? "bg-[#0055FF] text-white border-[#0047DD]"
                  : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:border-neutral-500"
              }`}
            >
              {s || "Todos"}
            </button>
          ))}
        </div>
      </div>

      {/* Tabela */}
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Ação</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Severidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Tenant</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Usuário</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">IP</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Data/Hora</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((e) => (
              <tr key={e.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-mono text-xs text-neutral-500">{e.id}</td>
                <td className="px-4 py-3 text-white font-medium text-xs">{e.action}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${severityConfig[e.severity]}`}>
                    {e.severity === "HIGH" && <AlertTriangle size={10} />}
                    {e.severity === "LOW"  && <Info size={10} />}
                    {e.severity}
                  </span>
                </td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{e.tenantId}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{e.userId}</td>
                <td className="px-4 py-3 font-mono text-xs text-neutral-500">{e.ip}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{e.createdAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-neutral-600">
        Exportação CEF disponível via API: <span className="font-mono">POST /siem/export/cef</span> — compatível com Wazuh, Elastic SIEM, Splunk e Microsoft Sentinel.
      </p>
    </div>
  );
};

export default SiemEventos;
