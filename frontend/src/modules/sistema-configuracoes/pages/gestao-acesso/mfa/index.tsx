import { useState } from "react";
import { ArrowLeft, Shield, CheckCircle, XCircle, QrCode } from "lucide-react";
import { useNavigate } from "react-router-dom";

const usuarios = [
  { id: "usr-001", nome: "Admin Master",    email: "admin@techdriver.com",   mfaAtivo: true,  ultima: "10/06/2026 08:00" },
  { id: "usr-002", nome: "Fernanda Ops",    email: "fernanda@techdriver.com", mfaAtivo: false, ultima: "—" },
  { id: "usr-003", nome: "Ricardo Audit",   email: "ricardo@techdriver.com",  mfaAtivo: true,  ultima: "09/06/2026 17:30" },
  { id: "usr-004", nome: "Carla Suporte",   email: "carla@techdriver.com",    mfaAtivo: false, ultima: "—" },
];

const MFAConfig = () => {
  const navigate = useNavigate();
  const [dados,   setDados]   = useState(usuarios);
  const [acao,    setAcao]    = useState<string | null>(null);

  const toggle = (id: string) => {
    setDados((prev) => prev.map((u) => u.id === id ? { ...u, mfaAtivo: !u.mfaAtivo } : u));
    const usr = dados.find((u) => u.id === id);
    setAcao(usr ? (usr.mfaAtivo ? "MFA desativado" : "MFA ativado") : null);
    setTimeout(() => setAcao(null), 3000);
  };

  const comMFA    = dados.filter((u) => u.mfaAtivo).length;
  const semMFA    = dados.filter((u) => !u.mfaAtivo).length;

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate(-1)}
        className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm"
      >
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold text-white">Autenticação Multi-Fator (MFA)</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Gerenciamento de MFA/2FA por usuário — TOTP via app autenticador. (doc/10 §Segurança)
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-neutral-900 border border-emerald-900/50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <Shield size={14} className="text-emerald-400" />
            <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Com MFA ativo</p>
          </div>
          <p className="text-3xl font-bold text-emerald-400">{comMFA}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
            <XCircle size={14} className="text-amber-400" />
            <p className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Sem MFA</p>
          </div>
          <p className="text-3xl font-bold text-amber-400">{semMFA}</p>
        </div>
      </div>

      {acao && (
        <div className="flex items-center gap-2 text-emerald-400 text-sm font-medium">
          <CheckCircle size={15} /> {acao} com sucesso.
        </div>
      )}

      {/* Tabela */}
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Usuário</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">E-mail</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Status MFA</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Última verificação</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Ação</th>
            </tr>
          </thead>
          <tbody>
            {dados.map((u) => (
              <tr key={u.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 text-white font-medium">{u.nome}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{u.email}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${
                    u.mfaAtivo
                      ? "text-emerald-400 bg-emerald-900/30 border-emerald-800/50"
                      : "text-neutral-400 bg-neutral-800 border-neutral-700"
                  }`}>
                    {u.mfaAtivo ? <><Shield size={10} /> Ativo</> : <><XCircle size={10} /> Inativo</>}
                  </span>
                </td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{u.ultima}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggle(u.id)}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg border transition-all ${
                        u.mfaAtivo
                          ? "bg-red-900/30 text-red-400 border-red-800/50 hover:bg-red-900/60"
                          : "bg-emerald-900/30 text-emerald-400 border-emerald-800/50 hover:bg-emerald-900/60"
                      }`}
                    >
                      {u.mfaAtivo ? "Desativar" : "Ativar"}
                    </button>
                    {!u.mfaAtivo && (
                      <button className="flex items-center gap-1 px-3 py-1 text-xs bg-[#0055FF]/10 text-[#5599FF] border border-[#0055FF]/30 rounded-lg hover:bg-[#0055FF]/20 transition-all">
                        <QrCode size={11} /> QR Code
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-neutral-600">
        Método: TOTP (RFC 6238) — compatível com Google Authenticator, Authy, Microsoft Authenticator.
        Endpoint: <span className="font-mono">POST /auth/mfa/enroll</span> · <span className="font-mono">POST /auth/mfa/verify</span>
      </p>
    </div>
  );
};

export default MFAConfig;
