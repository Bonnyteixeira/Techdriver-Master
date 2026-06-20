import { useState } from "react";
import { Shield, Check, X } from "lucide-react";

type Perfil = "OPERADOR" | "SUPERVISOR" | "ADMIN_CENTRAL";

interface Permissao {
  id: string;
  nome: string;
  descricao: string;
  area: string;
}

const permissoes: Permissao[] = [
  { id: "p1",  nome: "visualizar_corridas",     descricao: "Ver corridas em andamento",          area: "Corridas" },
  { id: "p2",  nome: "encerrar_corrida",         descricao: "Forçar encerramento de corrida",     area: "Corridas" },
  { id: "p3",  nome: "criar_corrida_manual",     descricao: "Criar corrida manualmente",          area: "Corridas" },
  { id: "p4",  nome: "visualizar_motoristas",    descricao: "Ver lista de motoristas",            area: "Motoristas" },
  { id: "p5",  nome: "bloquear_motorista",       descricao: "Bloquear/suspender motorista",       area: "Motoristas" },
  { id: "p6",  nome: "notificar_motoristas",     descricao: "Enviar push para motoristas",        area: "Comunicação" },
  { id: "p7",  nome: "acessar_financeiro",       descricao: "Ver dados financeiros",              area: "Financeiro" },
  { id: "p8",  nome: "emitir_reembolso",         descricao: "Processar reembolsos",               area: "Financeiro" },
  { id: "p9",  nome: "acessar_relatorios",       descricao: "Exportar e ver relatórios",          area: "Relatórios" },
  { id: "p10", nome: "gerenciar_operadores",     descricao: "Cadastrar/editar operadores",        area: "Administração" },
  { id: "p11", nome: "alterar_permissoes",       descricao: "Modificar permissões de perfis",     area: "Administração" },
  { id: "p12", nome: "acessar_auditoria",        descricao: "Ver logs de auditoria",              area: "Administração" },
];

const defaultPerms: Record<Perfil, string[]> = {
  OPERADOR:      ["p1", "p3", "p4", "p6"],
  SUPERVISOR:    ["p1", "p2", "p3", "p4", "p5", "p6", "p9"],
  ADMIN_CENTRAL: permissoes.map(p => p.id),
};

const perfis: Perfil[] = ["OPERADOR", "SUPERVISOR", "ADMIN_CENTRAL"];

const perfilCor: Record<Perfil, string> = {
  OPERADOR:      "text-blue-400",
  SUPERVISOR:    "text-purple-400",
  ADMIN_CENTRAL: "text-red-400",
};

const areas = [...new Set(permissoes.map(p => p.area))];

const PermissoesOperador: React.FC = () => {
  const [config, setConfig] = useState(defaultPerms);
  const [perfilSel, setPerfilSel] = useState<Perfil>("OPERADOR");

  const toggle = (pid: string) => {
    setConfig(prev => {
      const atual = prev[perfilSel];
      return {
        ...prev,
        [perfilSel]: atual.includes(pid) ? atual.filter(p => p !== pid) : [...atual, pid],
      };
    });
  };

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Permissões por Perfil</h2>
        <p className="text-neutral-400 text-sm mt-1">Configure as permissões de acesso para cada perfil de operador.</p>
      </div>

      <div className="flex gap-2">
        {perfis.map(p => (
          <button key={p} onClick={() => setPerfilSel(p)} className={`px-4 py-2 text-sm rounded-lg border transition-all ${perfilSel === p ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
            <span className={`font-semibold ${perfilSel === p ? "text-white" : perfilCor[p]}`}>{p}</span>
            <span className="ml-2 text-xs opacity-70">{config[p].length} permissões</span>
          </button>
        ))}
      </div>

      <div className="bg-neutral-900 border border-blue-800/30 rounded-xl p-1">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-neutral-800">
          <Shield size={14} className={perfilCor[perfilSel]} />
          <span className={`text-sm font-semibold ${perfilCor[perfilSel]}`}>{perfilSel}</span>
          <span className="text-xs text-neutral-500 ml-1">— {config[perfilSel].length} de {permissoes.length} permissões ativas</span>
        </div>
        {areas.map(area => (
          <div key={area} className="px-4 py-3 border-b border-neutral-800/50 last:border-0">
            <p className="text-xs text-neutral-500 uppercase tracking-wide mb-2">{area}</p>
            <div className="space-y-1.5">
              {permissoes.filter(p => p.area === area).map(perm => {
                const ativo = config[perfilSel].includes(perm.id);
                return (
                  <label key={perm.id} className="flex items-center gap-3 cursor-pointer group">
                    <button onClick={() => toggle(perm.id)} className={`w-5 h-5 rounded border flex items-center justify-center flex-shrink-0 transition-all ${ativo ? "bg-blue-600 border-blue-600" : "bg-neutral-800 border-neutral-700 group-hover:border-neutral-500"}`}>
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

      <div className="flex gap-2">
        <button className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">Salvar Permissões</button>
        <button onClick={() => setConfig(defaultPerms)} className="px-4 py-2 text-sm bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 transition-all">Restaurar Padrão</button>
      </div>
    </div>
  );
};

export default PermissoesOperador;
