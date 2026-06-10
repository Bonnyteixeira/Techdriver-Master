import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Search, CheckCircle, XCircle, RefreshCw, Plus } from "lucide-react";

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

type Perfil = "MASTER_ADMIN" | "SUPER_ADMIN" | "FINANCIAL_ADMIN" | "SUPPORT_ADMIN" | "AUDITOR_ADMIN";
type StatusUsuario = "ATIVO" | "BLOQUEADO";

interface Usuario {
  id: string;
  nome: string;
  email: string;
  perfil: Perfil;
  status: StatusUsuario;
  ultimoAcesso: string;
}

const usuariosMock: Usuario[] = [
  { id: "USR-001", nome: "Fábio Teixeira",   email: "fabio@techdriver.com.br",    perfil: "MASTER_ADMIN",    status: "ATIVO",     ultimoAcesso: "07/06/2026 09:12" },
  { id: "USR-002", nome: "Ana Paula Souza",  email: "ana.paula@techdriver.com.br",  perfil: "SUPER_ADMIN",     status: "ATIVO",     ultimoAcesso: "07/06/2026 08:45" },
  { id: "USR-003", nome: "Roberto Alves",    email: "roberto@techdriver.com.br",    perfil: "FINANCIAL_ADMIN", status: "ATIVO",     ultimoAcesso: "06/06/2026 17:30" },
  { id: "USR-004", nome: "Carla Mendes",     email: "carla@techdriver.com.br",      perfil: "SUPPORT_ADMIN",   status: "ATIVO",     ultimoAcesso: "07/06/2026 07:55" },
  { id: "USR-005", nome: "Marcos Lima",      email: "marcos@techdriver.com.br",     perfil: "AUDITOR_ADMIN",   status: "ATIVO",     ultimoAcesso: "05/06/2026 14:10" },
  { id: "USR-006", nome: "Juliana Costa",    email: "juliana@techdriver.com.br",    perfil: "SUPPORT_ADMIN",   status: "BLOQUEADO", ultimoAcesso: "01/06/2026 11:22" },
];

const perfilColor: Record<Perfil, string> = {
  MASTER_ADMIN:    "text-red-400 bg-red-900/20 border-red-800/40",
  SUPER_ADMIN:     "text-orange-400 bg-orange-900/20 border-orange-800/40",
  FINANCIAL_ADMIN: "text-amber-400 bg-amber-900/20 border-amber-800/40",
  SUPPORT_ADMIN:   "text-blue-400 bg-blue-900/20 border-blue-800/40",
  AUDITOR_ADMIN:   "text-purple-400 bg-purple-900/20 border-purple-800/40",
};

const Usuarios = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [dados, setDados] = useState(usuariosMock);
  const [busca, setBusca] = useState("");
  const [resetandoId, setResetandoId] = useState<string | null>(null);

  const filtrados = dados.filter(
    (u) => !busca || u.nome.toLowerCase().includes(busca.toLowerCase()) || u.email.includes(busca)
  );

  const toggleStatus = (id: string) => {
    setDados((prev) =>
      prev.map((u) =>
        u.id === id ? { ...u, status: u.status === "ATIVO" ? "BLOQUEADO" : "ATIVO" } : u
      )
    );
  };

  const resetarSenha = (id: string) => {
    setResetandoId(id);
    setTimeout(() => setResetandoId(null), 2000);
  };

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate("/sistema-configuracoes")} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white">
        <ArrowLeft size={22} /> <span className="text-sm font-medium">Voltar</span>
      </button>

      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold">Gestão de Usuários</h1>
        <button className="flex items-center gap-2 px-4 py-2 bg-[#0055FF] text-white text-sm font-semibold rounded-xl border border-[#0047DD] hover:bg-[#1A6BFF] transition-all">
          <Plus size={16} /> Novo Usuário
        </button>
      </div>

      <TopNav pathname={pathname} navigate={navigate} />

      <p className="text-neutral-400 text-sm mb-6">
        Usuários administrativos do Painel Master. RBAC obrigatório — cada perfil tem permissões estritamente definidas. (doc/9 — Módulo Usuários Administrativos)
      </p>

      <div className="relative mb-6 max-w-sm">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nome ou e-mail..."
          className="w-full bg-neutral-800 border border-neutral-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Nome</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">E-mail</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Perfil (RBAC)</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Último Acesso</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((u) => (
              <tr key={u.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-mono text-xs text-neutral-500">{u.id}</td>
                <td className="px-4 py-3 text-white font-medium">{u.nome}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{u.email}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold border ${perfilColor[u.perfil]}`}>
                    {u.perfil}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {u.status === "ATIVO"
                    ? <span className="inline-flex items-center gap-1 text-emerald-400 text-xs"><CheckCircle size={12} /> Ativo</span>
                    : <span className="inline-flex items-center gap-1 text-red-400 text-xs"><XCircle size={12} /> Bloqueado</span>
                  }
                </td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{u.ultimoAcesso}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button
                      onClick={() => toggleStatus(u.id)}
                      disabled={u.perfil === "MASTER_ADMIN"}
                      className="px-3 py-1 text-xs bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      {u.status === "ATIVO" ? "Bloquear" : "Desbloquear"}
                    </button>
                    <button
                      onClick={() => resetarSenha(u.id)}
                      className="flex items-center gap-1 px-3 py-1 text-xs bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all"
                    >
                      {resetandoId === u.id ? <><RefreshCw size={10} className="animate-spin" /> Enviado!</> : "Reset Senha"}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Usuarios;
