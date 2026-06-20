import { useState } from "react";
import { Building2, Plus, Settings, CheckCircle } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";

type StatusEmpresa = "ATIVA" | "SUSPENSA" | "TRIAL";

interface Empresa {
  id: string;
  nome: string;
  tipo: "FRANQUIA" | "WHITE_LABEL";
  cidade: string;
  plano: string;
  motoristas: number;
  receita: number;
  status: StatusEmpresa;
}

const empresas: Empresa[] = [
  { id: "e1", nome: "TechDriver BH Centro",    tipo: "FRANQUIA",     cidade: "Belo Horizonte/MG", plano: "Franquia Ouro",  motoristas: 48,  receita: 142000, status: "ATIVA" },
  { id: "e2", nome: "Mototaxi Express SP",      tipo: "WHITE_LABEL",  cidade: "São Paulo/SP",       plano: "Pro",            motoristas: 125, receita: 378000, status: "ATIVA" },
  { id: "e3", nome: "Rides Recife",             tipo: "FRANQUIA",     cidade: "Recife/PE",          plano: "Franquia Silver", motoristas: 31,  receita: 89000,  status: "ATIVA" },
  { id: "e4", nome: "NorteApp Manaus",          tipo: "WHITE_LABEL",  cidade: "Manaus/AM",          plano: "Starter",        motoristas: 22,  receita: 45000,  status: "TRIAL" },
  { id: "e5", nome: "TechDriver Fortaleza",     tipo: "FRANQUIA",     cidade: "Fortaleza/CE",       plano: "Franquia Ouro",  motoristas: 39,  receita: 112000, status: "ATIVA" },
  { id: "e6", nome: "RioMov",                   tipo: "WHITE_LABEL",  cidade: "Rio de Janeiro/RJ",  plano: "Pro",            motoristas: 0,   receita: 0,      status: "SUSPENSA" },
];

const statusCfg: Record<StatusEmpresa, string> = {
  ATIVA:    "text-green-400 bg-green-900/20 border-green-800/40",
  TRIAL:    "text-amber-400 bg-amber-900/20 border-amber-800/40",
  SUSPENSA: "text-red-400 bg-red-900/20 border-red-800/40",
};

const EmpresasCadastradas: React.FC = () => {
  const [filtro, setFiltro] = useState<"TODAS" | "FRANQUIA" | "WHITE_LABEL">("TODAS");
  const filtradas = filtro === "TODAS" ? empresas : empresas.filter(e => e.tipo === filtro);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Empresas Cadastradas</h2>
          <p className="text-neutral-400 text-sm mt-1">Todas as empresas (franquias e white-labels) no sistema.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Nova Empresa
        </button>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Building2 size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Total</p></div>
          <p className="text-2xl font-bold text-blue-400">{empresas.length}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Ativas</p></div>
          <p className="text-2xl font-bold text-green-400">{empresas.filter(e => e.status === "ATIVA").length}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Motoristas</p>
          <p className="text-2xl font-bold">{empresas.reduce((s, e) => s + e.motoristas, 0)}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Receita Total</p>
          <p className="text-2xl font-bold text-green-400">{fmtBRL(empresas.reduce((s, e) => s + e.receita, 0))}</p>
        </div>
      </div>

      <div className="flex gap-2">
        {(["TODAS", "FRANQUIA", "WHITE_LABEL"] as const).map(f => (
          <button key={f} onClick={() => setFiltro(f)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtro === f ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>{f}</button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Empresa</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Plano</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Motoristas</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Receita</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtradas.map(e => (
              <tr key={e.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3">
                  <p className="font-medium">{e.nome}</p>
                  <p className="text-xs text-neutral-500">{e.cidade}</p>
                </td>
                <td className="px-4 py-3">
                  <span className={`text-xs px-2 py-0.5 rounded border ${e.tipo === "FRANQUIA" ? "text-purple-400 bg-purple-900/20 border-purple-800/40" : "text-blue-400 bg-blue-900/20 border-blue-800/40"}`}>{e.tipo}</span>
                </td>
                <td className="px-4 py-3 text-xs text-neutral-400">{e.plano}</td>
                <td className="px-4 py-3 text-right">{e.motoristas}</td>
                <td className="px-4 py-3 text-right text-green-400 font-semibold">{fmtBRL(e.receita)}</td>
                <td className="px-4 py-3"><span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${statusCfg[e.status]}`}>{e.status}</span></td>
                <td className="px-4 py-3">
                  <button className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 transition-all">
                    <Settings size={10} /> Config
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default EmpresasCadastradas;
