import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Shield, Smartphone, Clock, XCircle, CheckCircle } from "lucide-react";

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

interface Sessao {
  id: string;
  usuario: string;
  dispositivo: string;
  ip: string;
  inicio: string;
  ativo: boolean;
}

const sessoesMock: Sessao[] = [
  { id: "SES-001", usuario: "fabio@techdriver.com.br",    dispositivo: "Chrome / Windows 11",        ip: "187.23.45.12", inicio: "07/06/2026 09:12", ativo: true },
  { id: "SES-002", usuario: "ana.paula@techdriver.com.br", dispositivo: "Safari / macOS Ventura",     ip: "189.44.10.22", inicio: "07/06/2026 08:47", ativo: true },
  { id: "SES-003", usuario: "carla@techdriver.com.br",    dispositivo: "Firefox / Windows 10",       ip: "191.55.23.90", inicio: "07/06/2026 07:30", ativo: true },
  { id: "SES-004", usuario: "fabio@techdriver.com.br",    dispositivo: "Edge / Windows 11",          ip: "187.23.45.12", inicio: "06/06/2026 22:15", ativo: false },
  { id: "SES-005", usuario: "marcos@techdriver.com.br",   dispositivo: "Chrome / Ubuntu 22.04",      ip: "201.33.77.41", inicio: "06/06/2026 14:10", ativo: false },
];

const mfaConfig = [
  { perfil: "MASTER_ADMIN",    obrigatorio: true },
  { perfil: "SUPER_ADMIN",     obrigatorio: true },
  { perfil: "FINANCIAL_ADMIN", obrigatorio: true },
  { perfil: "SUPPORT_ADMIN",   obrigatorio: false },
  { perfil: "AUDITOR_ADMIN",   obrigatorio: false },
];

const Seguranca = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [sessoes, setSessoes] = useState(sessoesMock);
  const [accessTTL, setAccessTTL] = useState(15);
  const [refreshTTL, setRefreshTTL] = useState(7);
  const [saved, setSaved] = useState(false);

  const revogarSessao = (id: string) => {
    setSessoes((prev) => prev.map((s) => s.id === id ? { ...s, ativo: false } : s));
  };

  const salvarConfig = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate("/sistema-configuracoes")} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white">
        <ArrowLeft size={22} /> <span className="text-sm font-medium">Voltar</span>
      </button>

      <h1 className="text-3xl font-bold mb-8">Segurança do Sistema</h1>
      <TopNav pathname={pathname} navigate={navigate} />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">

        {/* MFA */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Smartphone size={18} className="text-[#0055FF]" />
            <h2 className="text-lg font-bold">MFA (Autenticação de 2 Fatores)</h2>
          </div>
          <p className="text-neutral-400 text-sm mb-4">
            Obrigatório para MASTER_ADMIN, SUPER_ADMIN e FINANCIAL_ADMIN. (doc/10 — MFA)
          </p>
          <div className="flex flex-col gap-2">
            {mfaConfig.map((m) => (
              <div key={m.perfil} className="flex items-center justify-between p-3 bg-neutral-800 border border-neutral-700 rounded-xl">
                <span className="text-sm text-neutral-300 font-mono">{m.perfil}</span>
                {m.obrigatorio
                  ? <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-semibold"><CheckCircle size={12} /> Obrigatório</span>
                  : <span className="inline-flex items-center gap-1 text-xs text-neutral-500"><Shield size={12} /> Opcional</span>
                }
              </div>
            ))}
          </div>
        </div>

        {/* Token TTL */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Clock size={18} className="text-[#0055FF]" />
            <h2 className="text-lg font-bold">Validade dos Tokens (JWT)</h2>
          </div>
          <p className="text-neutral-400 text-sm mb-4">
            Access Token: 15 min. Refresh Token: 7 dias. Configurável pelo MASTER_ADMIN. (doc/10 — Autenticação)
          </p>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
                Access Token — Validade (minutos)
              </label>
              <input
                type="number"
                min="5"
                max="60"
                value={accessTTL}
                onChange={(e) => setAccessTTL(Number(e.target.value))}
                className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white w-40 focus:outline-none focus:border-[#0055FF] transition-colors"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
                Refresh Token — Validade (dias)
              </label>
              <input
                type="number"
                min="1"
                max="30"
                value={refreshTTL}
                onChange={(e) => setRefreshTTL(Number(e.target.value))}
                className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white w-40 focus:outline-none focus:border-[#0055FF] transition-colors"
              />
            </div>
            {saved && (
              <div className="flex items-center gap-2 p-2 bg-emerald-900/30 border border-emerald-800/50 rounded-xl">
                <CheckCircle size={14} className="text-emerald-400" />
                <p className="text-emerald-300 text-xs">Configurações salvas!</p>
              </div>
            )}
            <button
              onClick={salvarConfig}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-[#0055FF] text-white border border-[#0047DD] hover:bg-[#1A6BFF] transition-all w-fit"
            >
              Salvar Configuração
            </button>
          </div>
        </div>

        {/* Sessões Ativas */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 xl:col-span-2">
          <div className="flex items-center gap-2 mb-4">
            <Shield size={18} className="text-[#0055FF]" />
            <h2 className="text-lg font-bold">Gestão de Sessões</h2>
          </div>
          <p className="text-neutral-400 text-sm mb-4">
            Encerre sessões remotamente e revogue dispositivos. (doc/10 — Gestão de Sessões)
          </p>
          <div className="overflow-x-auto rounded-xl border border-neutral-800">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-800 bg-neutral-800/50">
                  <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
                  <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Usuário</th>
                  <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Dispositivo</th>
                  <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">IP</th>
                  <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Início</th>
                  <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Status</th>
                  <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Ação</th>
                </tr>
              </thead>
              <tbody>
                {sessoes.map((s) => (
                  <tr key={s.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-neutral-500">{s.id}</td>
                    <td className="px-4 py-3 text-neutral-300 text-xs">{s.usuario}</td>
                    <td className="px-4 py-3 text-neutral-400 text-xs">{s.dispositivo}</td>
                    <td className="px-4 py-3 font-mono text-xs text-neutral-500">{s.ip}</td>
                    <td className="px-4 py-3 text-neutral-400 text-xs">{s.inicio}</td>
                    <td className="px-4 py-3">
                      {s.ativo
                        ? <span className="inline-flex items-center gap-1 text-emerald-400 text-xs"><CheckCircle size={11} /> Ativa</span>
                        : <span className="inline-flex items-center gap-1 text-neutral-600 text-xs"><XCircle size={11} /> Encerrada</span>
                      }
                    </td>
                    <td className="px-4 py-3">
                      {s.ativo && (
                        <button
                          onClick={() => revogarSessao(s.id)}
                          className="px-3 py-1 text-xs bg-red-900/30 text-red-400 border border-red-800/40 rounded-lg hover:bg-red-900/50 transition-all"
                        >
                          Revogar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <p className="text-xs text-neutral-600 mt-4">
        RN-SEC-002: Senhas nunca em texto puro (Argon2id). RN-SEC-005: MFA obrigatório para administradores globais. RN-SEC-007: HTTPS/TLS 1.3 em toda comunicação.
      </p>
    </div>
  );
};

export default Seguranca;
