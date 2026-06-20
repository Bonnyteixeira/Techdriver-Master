import { useState } from "react";
import { Shield, Check, X, Building2 } from "lucide-react";

type Role = "MASTER_ADMIN" | "TENANT_ADMIN" | "MANAGER" | "SUPPORT_ADMIN" | "AUDITOR_ADMIN";

interface RolePermissao {
  id: string;
  nome: string;
  descricao: string;
  modulo: string;
}

const permissoes: RolePermissao[] = [
  { id: "pm1",  nome: "criar_empresa",         descricao: "Criar nova empresa/tenant",         modulo: "Empresas" },
  { id: "pm2",  nome: "editar_empresa",         descricao: "Editar dados da empresa",           modulo: "Empresas" },
  { id: "pm3",  nome: "suspender_empresa",      descricao: "Suspender ou desativar empresa",    modulo: "Empresas" },
  { id: "pm4",  nome: "ver_financeiro_global",  descricao: "Ver financeiro de todas empresas",  modulo: "Financeiro" },
  { id: "pm5",  nome: "configurar_integracoes", descricao: "Configurar integrações externas",   modulo: "Integrações" },
  { id: "pm6",  nome: "gerenciar_usuarios",     descricao: "Criar e editar usuários",           modulo: "Usuários" },
  { id: "pm7",  nome: "ver_auditoria",          descricao: "Ver logs de auditoria",             modulo: "Auditoria" },
  { id: "pm8",  nome: "exportar_dados",         descricao: "Exportar dados globais",            modulo: "Relatórios" },
];

const defaultRoles: Record<Role, string[]> = {
  MASTER_ADMIN:   permissoes.map(p => p.id),
  TENANT_ADMIN:   ["pm2", "pm6", "pm7"],
  MANAGER:        ["pm6", "pm7"],
  SUPPORT_ADMIN:  ["pm7"],
  AUDITOR_ADMIN:  ["pm7", "pm8"],
};

const roles: Role[] = ["MASTER_ADMIN", "TENANT_ADMIN", "MANAGER", "SUPPORT_ADMIN", "AUDITOR_ADMIN"];
const modulos = [...new Set(permissoes.map(p => p.modulo))];

const AcessosPermissoes: React.FC = () => {
  const [config, setConfig] = useState(defaultRoles);
  const [roleSel, setRoleSel] = useState<Role>("TENANT_ADMIN");

  const toggle = (pid: string) => {
    if (roleSel === "MASTER_ADMIN") return;
    setConfig(prev => {
      const atual = prev[roleSel];
      return { ...prev, [roleSel]: atual.includes(pid) ? atual.filter(p => p !== pid) : [...atual, pid] };
    });
  };

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Acessos & Permissões</h2>
        <p className="text-neutral-400 text-sm mt-1">Controle de acesso por role — papéis, permissões e hierarquia multi-empresa.</p>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Building2 size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Roles Configuradas</p></div>
          <p className="text-2xl font-bold text-blue-400">{roles.length}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Permissões Disponíveis</p>
          <p className="text-2xl font-bold">{permissoes.length}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Role Ativa</p>
          <p className="text-sm font-bold text-green-400 truncate">{roleSel}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Permissões na Role</p>
          <p className="text-2xl font-bold">{config[roleSel].length}</p>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        {roles.map(r => (
          <button key={r} onClick={() => setRoleSel(r)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${roleSel === r ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
            {r} <span className="opacity-60">({config[r].length})</span>
          </button>
        ))}
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-neutral-800">
          <Shield size={14} className="text-blue-400" />
          <span className="text-sm font-semibold text-blue-400">{roleSel}</span>
          {roleSel === "MASTER_ADMIN" && <span className="text-xs text-neutral-500 ml-1">— todas as permissões (fixo)</span>}
        </div>
        {modulos.map(modulo => (
          <div key={modulo} className="px-4 py-3 border-b border-neutral-800/50 last:border-0">
            <p className="text-xs text-neutral-500 uppercase tracking-wide mb-2">{modulo}</p>
            <div className="space-y-1.5">
              {permissoes.filter(p => p.modulo === modulo).map(perm => {
                const ativo = config[roleSel].includes(perm.id);
                return (
                  <label key={perm.id} className={`flex items-center gap-3 ${roleSel !== "MASTER_ADMIN" ? "cursor-pointer" : "cursor-default opacity-80"} group`}>
                    <button onClick={() => toggle(perm.id)} disabled={roleSel === "MASTER_ADMIN"} className={`w-5 h-5 rounded border flex items-center justify-center flex-shrink-0 transition-all ${ativo ? "bg-blue-600 border-blue-600" : "bg-neutral-800 border-neutral-700 group-hover:border-neutral-500"}`}>
                      {ativo ? <Check size={11} className="text-white" /> : <X size={11} className="text-neutral-600" />}
                    </button>
                    <div>
                      <span className="text-sm font-medium text-neutral-300">{perm.descricao}</span>
                      <span className="text-xs text-neutral-600 ml-2 font-mono">{perm.nome}</span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <button disabled={roleSel === "MASTER_ADMIN"} className="px-4 py-2.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
        Salvar Permissões da Role
      </button>
    </div>
  );
};

export default AcessosPermissoes;
