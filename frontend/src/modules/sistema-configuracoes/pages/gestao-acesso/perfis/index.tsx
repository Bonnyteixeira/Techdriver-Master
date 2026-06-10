import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Check, X } from "lucide-react";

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

interface PermissaoRow {
  recurso: string;
  master: boolean;
  super: boolean;
  financial: boolean;
  support: boolean;
  auditor: boolean;
}

const permissoes: PermissaoRow[] = [
  { recurso: "Dashboard Global",            master: true,  super: true,  financial: true,  support: true,  auditor: true  },
  { recurso: "Criar/Editar Operações",       master: true,  super: true,  financial: false, support: false, auditor: false },
  { recurso: "Suspender/Bloquear Operações", master: true,  super: false, financial: false, support: false, auditor: false },
  { recurso: "Gestão de Franquias",          master: true,  super: true,  financial: false, support: false, auditor: false },
  { recurso: "Aprovar Franquias",            master: true,  super: false, financial: false, support: false, auditor: false },
  { recurso: "Financeiro Global",            master: true,  super: false, financial: true,  support: false, auditor: true  },
  { recurso: "Royalties e Repasses",         master: true,  super: false, financial: true,  support: false, auditor: true  },
  { recurso: "Gestão de Cidades",            master: true,  super: true,  financial: false, support: false, auditor: false },
  { recurso: "Suporte a Usuários",           master: true,  super: true,  financial: false, support: true,  auditor: false },
  { recurso: "Auditoria (somente leitura)",  master: true,  super: true,  financial: true,  support: false, auditor: true  },
  { recurso: "Gestão de Usuários Admin",     master: true,  super: false, financial: false, support: false, auditor: false },
  { recurso: "Configurações do Sistema",     master: true,  super: false, financial: false, support: false, auditor: false },
  { recurso: "Backup e Recuperação",         master: true,  super: false, financial: false, support: false, auditor: false },
  { recurso: "Segurança e MFA",              master: true,  super: false, financial: false, support: false, auditor: false },
];

const Yn = ({ v }: { v: boolean }) =>
  v
    ? <Check size={16} className="text-emerald-400 mx-auto" />
    : <X     size={16} className="text-neutral-700 mx-auto" />;

const Perfis = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate("/sistema-configuracoes")} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white">
        <ArrowLeft size={22} /> <span className="text-sm font-medium">Voltar</span>
      </button>

      <h1 className="text-3xl font-bold mb-8">Perfis de Acesso</h1>
      <TopNav pathname={pathname} navigate={navigate} />

      <p className="text-neutral-400 text-sm mb-6">
        Matriz RBAC do Painel Master. Permissões são definidas por papel e não podem ser customizadas individualmente. (doc/9 — RBAC, doc/10 — Least Privilege)
      </p>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium w-64">Recurso</th>
              <th className="text-center px-3 py-3 text-xs text-red-400 uppercase tracking-wide font-medium">MASTER</th>
              <th className="text-center px-3 py-3 text-xs text-orange-400 uppercase tracking-wide font-medium">SUPER</th>
              <th className="text-center px-3 py-3 text-xs text-amber-400 uppercase tracking-wide font-medium">FINANCIAL</th>
              <th className="text-center px-3 py-3 text-xs text-blue-400 uppercase tracking-wide font-medium">SUPPORT</th>
              <th className="text-center px-3 py-3 text-xs text-purple-400 uppercase tracking-wide font-medium">AUDITOR</th>
            </tr>
          </thead>
          <tbody>
            {permissoes.map((p) => (
              <tr key={p.recurso} className="border-b border-neutral-800/50 hover:bg-neutral-800/20 transition-colors">
                <td className="px-4 py-3 text-neutral-300 text-sm">{p.recurso}</td>
                <td className="px-3 py-3 text-center"><Yn v={p.master} /></td>
                <td className="px-3 py-3 text-center"><Yn v={p.super} /></td>
                <td className="px-3 py-3 text-center"><Yn v={p.financial} /></td>
                <td className="px-3 py-3 text-center"><Yn v={p.support} /></td>
                <td className="px-3 py-3 text-center"><Yn v={p.auditor} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-neutral-600 mt-4">
        RN-SEC-008: Nenhum usuário pode acessar recursos fora de sua permissão. MFA obrigatório para MASTER_ADMIN, SUPER_ADMIN e FINANCIAL_ADMIN.
      </p>
    </div>
  );
};

export default Perfis;
