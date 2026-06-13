import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Search, CheckCircle, XCircle, RefreshCw, Plus, X, Eye, EyeOff, MessageSquare, UserCheck } from "lucide-react";
import api from "../../../../../services/api";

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

const PERFIS_DISPONIVEIS = [
  { value: "MASTER_ADMIN",    label: "Master Admin",    color: "text-red-400" },
  { value: "SUPER_ADMIN",     label: "Super Admin",     color: "text-orange-400" },
  { value: "FINANCIAL_ADMIN", label: "Financeiro",      color: "text-amber-400" },
  { value: "SUPPORT_ADMIN",   label: "Suporte",         color: "text-blue-400" },
  { value: "AUDITOR_ADMIN",   label: "Auditor",         color: "text-purple-400" },
];

// ─── Modal Novo Usuário ───────────────────────────────────────────────────────

interface NovoUsuarioForm {
  name: string;
  email: string;
  password: string;
  role: string;
}

interface NovoUsuarioModalProps {
  onClose: () => void;
  onSuccess: (u: Usuario) => void;
}

function NovoUsuarioModal({ onClose, onSuccess }: NovoUsuarioModalProps) {
  const [form, setForm] = useState<NovoUsuarioForm>({
    name: '', email: '', password: '', role: 'SUPPORT_ADMIN',
  });
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (field: keyof NovoUsuarioForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(prev => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || form.password.length < 6) {
      setError('Preencha todos os campos. Senha mínima: 6 caracteres.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/users', {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        role: form.role,
      });
      const created = data.data;
      onSuccess({
        id: created.id?.slice(0, 7).toUpperCase() ?? 'USR-NEW',
        nome: created.name ?? form.name,
        email: created.email ?? form.email,
        perfil: (created.role ?? form.role) as Perfil,
        status: 'ATIVO',
        ultimoAcesso: '—',
      });
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setError(Array.isArray(msg) ? msg.join(', ') : (msg ?? 'Erro ao criar usuário.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl w-full max-w-md">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-800">
          <div className="flex items-center gap-2.5">
            <UserCheck size={18} className="text-blue-400" />
            <h2 className="text-base font-semibold text-white">Novo Funcionário</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Aviso mensageiro */}
        <div className="mx-5 mt-4 flex items-start gap-2.5 px-3 py-2.5 bg-blue-600/10 border border-blue-600/20 rounded-lg">
          <MessageSquare size={14} className="text-blue-400 mt-0.5 flex-shrink-0" />
          <p className="text-xs text-blue-300 leading-relaxed">
            Ao cadastrar este funcionário, ele ficará automaticamente disponível como contato no sistema de mensagens internas.
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="px-5 py-4 flex flex-col gap-4">
          {/* Nome */}
          <div>
            <label className="block text-xs font-medium text-neutral-400 uppercase tracking-wide mb-1.5">
              Nome completo
            </label>
            <input
              required
              value={form.name}
              onChange={set('name')}
              placeholder="Ex: Maria Santos"
              className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-blue-600 transition-colors"
            />
          </div>

          {/* E-mail */}
          <div>
            <label className="block text-xs font-medium text-neutral-400 uppercase tracking-wide mb-1.5">
              E-mail
            </label>
            <input
              required
              type="email"
              value={form.email}
              onChange={set('email')}
              placeholder="funcionario@empresa.com.br"
              className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-blue-600 transition-colors"
            />
          </div>

          {/* Senha */}
          <div>
            <label className="block text-xs font-medium text-neutral-400 uppercase tracking-wide mb-1.5">
              Senha inicial
            </label>
            <div className="relative">
              <input
                required
                type={showPwd ? 'text' : 'password'}
                value={form.password}
                onChange={set('password')}
                placeholder="Mínimo 6 caracteres"
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 pr-10 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-blue-600 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPwd(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300"
              >
                {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>

          {/* Perfil / Role */}
          <div>
            <label className="block text-xs font-medium text-neutral-400 uppercase tracking-wide mb-1.5">
              Perfil de acesso
            </label>
            <select
              value={form.role}
              onChange={set('role')}
              className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-600 transition-colors appearance-none cursor-pointer"
            >
              {PERFIS_DISPONIVEIS.map(p => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
            <p className="text-xs text-neutral-600 mt-1.5">
              As permissões são determinadas pelo perfil RBAC selecionado.
            </p>
          </div>

          {error && (
            <div className="px-3 py-2 bg-red-900/20 border border-red-800/40 rounded-lg text-xs text-red-400">
              {error}
            </div>
          )}

          {/* Footer */}
          <div className="flex gap-3 justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-sm bg-[#0055FF] text-white rounded-lg hover:bg-[#1A6BFF] disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium flex items-center gap-2"
            >
              {loading ? (
                <><span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Criando…</>
              ) : (
                <><Plus size={14} /> Criar Funcionário</>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const Usuarios = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [dados, setDados] = useState(usuariosMock);
  const [busca, setBusca] = useState("");
  const [resetandoId, setResetandoId] = useState<string | null>(null);
  const [showNovoModal, setShowNovoModal] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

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

  const handleNovoUsuario = (u: Usuario) => {
    setDados(prev => [u, ...prev]);
    setShowNovoModal(false);
    setSuccessMsg(`Funcionário "${u.nome}" criado e disponível no mensageiro.`);
    setTimeout(() => setSuccessMsg(''), 5000);
  };

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate("/sistema-configuracoes")} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white">
        <ArrowLeft size={22} /> <span className="text-sm font-medium">Voltar</span>
      </button>

      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold">Gestão de Usuários</h1>
        <button
          onClick={() => setShowNovoModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-[#0055FF] text-white text-sm font-semibold rounded-xl border border-[#0047DD] hover:bg-[#1A6BFF] transition-all"
        >
          <Plus size={16} /> Novo Usuário
        </button>
      </div>

      <TopNav pathname={pathname} navigate={navigate} />

      {successMsg && (
        <div className="flex items-center gap-2.5 mb-5 px-4 py-3 bg-emerald-900/20 border border-emerald-800/40 rounded-xl text-emerald-400 text-sm">
          <CheckCircle size={15} className="flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <p className="text-neutral-400 text-sm mb-6">
        Usuários administrativos do Painel Master. RBAC obrigatório — cada perfil tem permissões estritamente definidas.
        Funcionários cadastrados ficam disponíveis no sistema de mensagens internas.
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

      {showNovoModal && (
        <NovoUsuarioModal
          onClose={() => setShowNovoModal(false)}
          onSuccess={handleNovoUsuario}
        />
      )}
    </div>
  );
};

export default Usuarios;
