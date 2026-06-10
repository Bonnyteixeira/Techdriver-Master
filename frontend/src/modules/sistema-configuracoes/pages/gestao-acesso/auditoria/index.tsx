import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const TopNav = ({ pathname, navigate }: { pathname: string; navigate: (p: string) => void }) => {
  const buttons = [
    { label: "Usuários",  path: "/sistema-configuracoes/gestao-acesso/usuarios" },
    { label: "Perfis",    path: "/sistema-configuracoes/gestao-acesso/perfis" },
    { label: "Auditoria", path: "/sistema-configuracoes/gestao-acesso/auditoria" },
    { label: "Segurança", path: "/sistema-configuracoes/gestao-acesso/seguranca" },
  ];
  return (
    <div className="flex flex-wrap gap-3 mb-8">
      {buttons.map((btn) => (
        <button
          key={btn.path}
          onClick={() => navigate(btn.path)}
          className={`px-5 py-2 rounded-lg font-semibold text-sm transition-all ${
            pathname.startsWith(btn.path)
              ? "bg-[#0055FF] text-white shadow-md border border-[#1A6BFF]"
              : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700 border border-neutral-700"
          }`}
        >
          {btn.label}
        </button>
      ))}
    </div>
  );
};

type TipoAuditoria = "LOGIN" | "OPERACIONAL" | "FINANCEIRO";

interface LogAuditoria {
  id: string;
  tipo: TipoAuditoria;
  usuario: string;
  perfil: string;
  acao: string;
  ip: string;
  data: string;
  tenant: string;
}

const logs: LogAuditoria[] = [
  { id: "AUD-001", tipo: "LOGIN",       usuario: "fabio@techdriver.com.br",    perfil: "MASTER_ADMIN",    acao: "Login realizado",                     ip: "187.23.45.12",  data: "07/06/2026 09:12", tenant: "GLOBAL" },
  { id: "AUD-002", tipo: "OPERACIONAL", usuario: "ana.paula@techdriver.com.br", perfil: "SUPER_ADMIN",     acao: "Franquia CAT-FRQ-004 aprovada",        ip: "189.44.10.22",  data: "07/06/2026 08:47", tenant: "GLOBAL" },
  { id: "AUD-003", tipo: "FINANCEIRO",  usuario: "roberto@techdriver.com.br",   perfil: "FINANCIAL_ADMIN", acao: "Repasse de royalties processado",       ip: "200.10.88.55",  data: "07/06/2026 08:00", tenant: "GLOBAL" },
  { id: "AUD-004", tipo: "OPERACIONAL", usuario: "carla@techdriver.com.br",     perfil: "SUPPORT_ADMIN",   acao: "Motorista M-003 status → EM_ANALISE",  ip: "191.55.23.90",  data: "06/06/2026 17:30", tenant: "CAT-001" },
  { id: "AUD-005", tipo: "LOGIN",       usuario: "marcos@techdriver.com.br",    perfil: "AUDITOR_ADMIN",   acao: "Login realizado",                     ip: "201.33.77.41",  data: "06/06/2026 14:10", tenant: "GLOBAL" },
  { id: "AUD-006", tipo: "OPERACIONAL", usuario: "fabio@techdriver.com.br",    perfil: "MASTER_ADMIN",    acao: "Cidade Campinas/SP transferida",        ip: "187.23.45.12",  data: "06/06/2026 11:05", tenant: "GLOBAL" },
  { id: "AUD-007", tipo: "FINANCEIRO",  usuario: "roberto@techdriver.com.br",   perfil: "FINANCIAL_ADMIN", acao: "Saque R$ 12.500,00 aprovado",           ip: "200.10.88.55",  data: "05/06/2026 16:45", tenant: "GLOBAL" },
  { id: "AUD-008", tipo: "OPERACIONAL", usuario: "fabio@techdriver.com.br",    perfil: "MASTER_ADMIN",    acao: "Usuário USR-006 bloqueado",             ip: "187.23.45.12",  data: "01/06/2026 11:30", tenant: "GLOBAL" },
];

const tipoConfig: Record<TipoAuditoria, string> = {
  LOGIN:       "text-blue-400 bg-blue-900/20 border-blue-800/40",
  OPERACIONAL: "text-amber-400 bg-amber-900/20 border-amber-800/40",
  FINANCEIRO:  "text-emerald-400 bg-emerald-900/20 border-emerald-800/40",
};

const Auditoria = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [filtroTipo, setFiltroTipo] = useState<TipoAuditoria | "">("");

  const filtrados = filtroTipo ? logs.filter((l) => l.tipo === filtroTipo) : logs;

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate("/sistema-configuracoes")} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white">
        <ArrowLeft size={22} /> <span className="text-sm font-medium">Voltar</span>
      </button>

      <h1 className="text-3xl font-bold mb-8">Auditoria do Sistema</h1>
      <TopNav pathname={pathname} navigate={navigate} />

      <p className="text-neutral-400 text-sm mb-4">
        Registros completos de login, ações operacionais e movimentações financeiras. Campos: Usuário, IP, Data, Hora, Dispositivo, Tenant, Ação. (doc/9 — Módulo Auditoria, doc/10 — Logs)
      </p>

      {/* Filter */}
      <div className="flex items-center gap-3 mb-6">
        <span className="text-xs text-neutral-400">Tipo:</span>
        {(["", "LOGIN", "OPERACIONAL", "FINANCEIRO"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setFiltroTipo(t)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              filtroTipo === t
                ? "bg-[#0055FF] text-white border-[#0047DD]"
                : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:border-neutral-500"
            }`}
          >
            {t || "Todos"}
          </button>
        ))}
        <span className="ml-auto text-xs text-neutral-600">{filtrados.length} registro{filtrados.length !== 1 ? "s" : ""}</span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Usuário</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Perfil</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Ação</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">IP</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Tenant</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Data/Hora</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((log) => (
              <tr key={log.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-mono text-xs text-neutral-500">{log.id}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold border ${tipoConfig[log.tipo]}`}>
                    {log.tipo}
                  </span>
                </td>
                <td className="px-4 py-3 text-neutral-300 text-xs">{log.usuario}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs font-mono">{log.perfil}</td>
                <td className="px-4 py-3 text-white text-sm">{log.acao}</td>
                <td className="px-4 py-3 font-mono text-xs text-neutral-500">{log.ip}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs font-mono">{log.tenant}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{log.data}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-neutral-600 mt-4">
        RN-SEC-001: Toda ação administrativa é auditada. RN-SEC-006: Nenhum dado sensível aparece nestes logs.
      </p>
    </div>
  );
};

export default Auditoria;
