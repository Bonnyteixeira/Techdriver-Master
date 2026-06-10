import { ArrowLeft, ShieldAlert, ShieldCheck, AlertTriangle, LogIn, Activity } from "lucide-react";
import { useNavigate } from "react-router-dom";

const SiemDashboard = () => {
  const navigate = useNavigate();

  const stats = [
    { label: "Total de Eventos",        value: 1_847, delta: "+234 hoje", icon: <Activity size={18} className="text-[#00E5FF]" />,     border: "border-neutral-800" },
    { label: "Eventos Críticos",         value: 3,     delta: "últimas 24h", icon: <ShieldAlert size={18} className="text-fuchsia-400" />, border: "border-fuchsia-900/50" },
    { label: "Alta Severidade",          value: 11,    delta: "últimas 24h", icon: <AlertTriangle size={18} className="text-red-400" />,   border: "border-red-900/50" },
    { label: "Falhas de Login",          value: 28,    delta: "últimas 24h", icon: <LogIn size={18} className="text-amber-400" />,         border: "border-amber-900/50" },
    { label: "Atividade Suspeita",       value: 4,     delta: "últimas 24h", icon: <ShieldAlert size={18} className="text-orange-400" />,  border: "border-orange-900/50" },
    { label: "Eventos Normais (LOW)",    value: 1_801, delta: "sem risco",   icon: <ShieldCheck size={18} className="text-emerald-400" />, border: "border-emerald-900/30" },
  ];

  const timeline = [
    { hora: "08:14", acao: "LOGIN_FAILED",        severidade: "MEDIUM",   cor: "text-amber-400"  },
    { hora: "07:50", acao: "SUSPICIOUS_ACTIVITY", severidade: "HIGH",     cor: "text-red-400"    },
    { hora: "07:30", acao: "LOGIN_SUCCESS",        severidade: "LOW",      cor: "text-emerald-400" },
    { hora: "23:10", acao: "TENANT_BLOCKED",       severidade: "HIGH",     cor: "text-red-400"    },
    { hora: "18:45", acao: "MFA_FAILED",           severidade: "MEDIUM",   cor: "text-amber-400"  },
  ];

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Dashboard SIEM</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Visão consolidada de segurança — métricas para triagem de incidentes. (doc/10 §Monitoramento)
        </p>
      </div>

      {/* Cards de estatísticas */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {stats.map((s) => (
          <div key={s.label} className={`bg-neutral-900 border ${s.border} rounded-xl p-5`}>
            <div className="flex items-center gap-2 mb-2">{s.icon}<p className="text-xs text-neutral-400">{s.label}</p></div>
            <p className="text-3xl font-bold text-white">{s.value.toLocaleString("pt-BR")}</p>
            <p className="text-xs text-neutral-500 mt-0.5">{s.delta}</p>
          </div>
        ))}
      </div>

      {/* Timeline de eventos recentes */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-white mb-4">Últimos eventos de risco</h2>
        <div className="space-y-3">
          {timeline.map((t, i) => (
            <div key={i} className="flex items-center gap-4 border-b border-neutral-800/50 pb-3 last:border-0 last:pb-0">
              <span className="font-mono text-xs text-neutral-500 w-14">{t.hora}</span>
              <span className="text-xs font-medium text-white flex-1">{t.acao}</span>
              <span className={`text-xs font-semibold ${t.cor}`}>{t.severidade}</span>
            </div>
          ))}
        </div>
      </div>

      {/* CEF Export info */}
      <div className="bg-neutral-900 border border-[#0055FF]/30 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-white mb-2">Exportação CEF (Common Event Format)</h2>
        <p className="text-neutral-400 text-xs leading-relaxed">
          Todos os eventos podem ser exportados no formato CEF para integração com <strong className="text-neutral-300">Wazuh</strong>, <strong className="text-neutral-300">Elastic SIEM</strong>, <strong className="text-neutral-300">Splunk</strong> e <strong className="text-neutral-300">Microsoft Sentinel</strong>.
          Endpoint: <span className="font-mono text-[#5599FF]">POST /siem/export/cef</span> — requer role MASTER_ADMIN ou AUDITOR_ADMIN.
        </p>
        <div className="mt-3 p-3 bg-neutral-950 rounded-lg font-mono text-xs text-emerald-400 overflow-x-auto">
          CEF:0|TechDriver|TechDriver Backend|1.0|&#123;id&#125;|LOGIN_FAILED|5|suser=usr-210 cs1=tenant-abc src=187.32.11.4 rt=1749542040000
        </div>
      </div>
    </div>
  );
};

export default SiemDashboard;
