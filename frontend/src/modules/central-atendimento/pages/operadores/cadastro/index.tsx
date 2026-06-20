import { useState } from "react";
import { Plus, Edit2, Shield, User } from "lucide-react";

type Perfil = "OPERADOR" | "SUPERVISOR" | "ADMIN_CENTRAL";
type StatusOp = "ATIVO" | "INATIVO" | "FERIAS";

interface Operador {
  id: string;
  nome: string;
  email: string;
  perfil: Perfil;
  turno: string;
  status: StatusOp;
  chamadosHoje: number;
}

const operadores: Operador[] = [
  { id: "o1", nome: "Maria Santos",    email: "maria@techdriver.com",   perfil: "SUPERVISOR",     turno: "08h–17h", status: "ATIVO",   chamadosHoje: 23 },
  { id: "o2", nome: "João Silva",      email: "joao@techdriver.com",    perfil: "OPERADOR",       turno: "08h–17h", status: "ATIVO",   chamadosHoje: 18 },
  { id: "o3", nome: "Ana Lima",        email: "ana@techdriver.com",     perfil: "OPERADOR",       turno: "14h–23h", status: "ATIVO",   chamadosHoje: 31 },
  { id: "o4", nome: "Carlos Mendes",   email: "carlos@techdriver.com",  perfil: "OPERADOR",       turno: "14h–23h", status: "FERIAS",  chamadosHoje: 0 },
  { id: "o5", nome: "Fabiana Costa",   email: "fabiana@techdriver.com", perfil: "ADMIN_CENTRAL",  turno: "Flexível", status: "ATIVO",  chamadosHoje: 7 },
  { id: "o6", nome: "Roberto Alves",   email: "roberto@techdriver.com", perfil: "OPERADOR",       turno: "23h–08h", status: "INATIVO", chamadosHoje: 0 },
];

const perfilCor: Record<Perfil, string> = {
  OPERADOR:      "text-blue-400 bg-blue-900/20 border-blue-800/40",
  SUPERVISOR:    "text-purple-400 bg-purple-900/20 border-purple-800/40",
  ADMIN_CENTRAL: "text-red-400 bg-red-900/20 border-red-800/40",
};

const statusCor: Record<StatusOp, string> = {
  ATIVO:   "text-green-400 bg-green-900/20 border-green-800/40",
  INATIVO: "text-neutral-500 bg-neutral-800 border-neutral-700",
  FERIAS:  "text-amber-400 bg-amber-900/20 border-amber-800/40",
};

const CadastroOperador: React.FC = () => {
  const [mostraForm, setMostraForm] = useState(false);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [perfil, setPerfil] = useState<Perfil>("OPERADOR");

  const ativos = operadores.filter(o => o.status === "ATIVO").length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Cadastro de Operadores</h2>
          <p className="text-neutral-400 text-sm mt-1">Gerencie os operadores da central de atendimento.</p>
        </div>
        <button onClick={() => setMostraForm(!mostraForm)} className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Novo Operador
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Ativos</p>
          <p className="text-2xl font-bold text-green-400">{ativos}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Total Cadastrados</p>
          <p className="text-2xl font-bold">{operadores.length}</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Chamados Hoje</p>
          <p className="text-2xl font-bold text-blue-400">{operadores.reduce((s, o) => s + o.chamadosHoje, 0)}</p>
        </div>
      </div>

      {mostraForm && (
        <div className="bg-neutral-900 border border-blue-800/40 rounded-xl p-5">
          <h3 className="text-sm font-semibold mb-4">Novo Operador</h3>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="text-xs text-neutral-400 mb-1 block">Nome</label>
              <input value={nome} onChange={e => setNome(e.target.value)} placeholder="Nome completo" className="w-full px-3 py-2 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label className="text-xs text-neutral-400 mb-1 block">Email</label>
              <input value={email} onChange={e => setEmail(e.target.value)} placeholder="email@techdriver.com" className="w-full px-3 py-2 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg focus:outline-none focus:border-blue-500" />
            </div>
          </div>
          <div className="mb-4">
            <label className="text-xs text-neutral-400 mb-1 block">Perfil</label>
            <div className="flex gap-2">
              {(["OPERADOR", "SUPERVISOR", "ADMIN_CENTRAL"] as Perfil[]).map(p => (
                <button key={p} onClick={() => setPerfil(p)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${perfil === p ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>{p}</button>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <button className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">Cadastrar</button>
            <button onClick={() => setMostraForm(false)} className="px-4 py-2 text-sm bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 transition-all">Cancelar</button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Operador</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Perfil</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Turno</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Chamados Hoje</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ações</th>
            </tr>
          </thead>
          <tbody>
            {operadores.map(o => (
              <tr key={o.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-neutral-700 flex items-center justify-center flex-shrink-0">
                      <User size={12} className="text-neutral-400" />
                    </div>
                    <div>
                      <p className="font-medium text-sm">{o.nome}</p>
                      <p className="text-xs text-neutral-500">{o.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${perfilCor[o.perfil]}`}>
                    <Shield size={9} /> {o.perfil}
                  </span>
                </td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{o.turno}</td>
                <td className="px-4 py-3 text-right text-neutral-300">{o.chamadosHoje}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${statusCor[o.status]}`}>{o.status}</span>
                </td>
                <td className="px-4 py-3">
                  <button className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 transition-all">
                    <Edit2 size={10} /> Editar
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

export default CadastroOperador;
