import { Plus, Shield, Clock, CheckCircle, AlertTriangle } from "lucide-react";
import { fmtDate } from "../../../../lib/utils";

type StatusMarca = "REGISTRADA" | "EM_ANALISE" | "OPOSICAO" | "INDEFERIDA";

interface RegistroINPI {
  id: string;
  marca: string;
  tipo: "NOMINAL" | "MISTA" | "FIGURATIVA";
  numero: string;
  classes: string;
  depositado: string;
  vencimento: string | null;
  status: StatusMarca;
}

const registros: RegistroINPI[] = [
  { id: "r1", marca: "TECHDRIVER",         tipo: "NOMINAL",    numero: "BR 50 2024 000123-4", classes: "Classe 39",         depositado: "2024-01-15", vencimento: "2034-01-15", status: "REGISTRADA" },
  { id: "r2", marca: "TECHDRIVER + Logo",  tipo: "MISTA",      numero: "BR 50 2024 000456-7", classes: "Classes 38, 39, 42", depositado: "2024-02-10", vencimento: null,          status: "EM_ANALISE" },
  { id: "r3", marca: "TD PAY",             tipo: "NOMINAL",    numero: "BR 50 2024 000789-0", classes: "Classe 36",         depositado: "2024-04-20", vencimento: null,          status: "OPOSICAO" },
  { id: "r4", marca: "TDDRIVER",           tipo: "NOMINAL",    numero: "BR 50 2023 999111-1", classes: "Classe 39",         depositado: "2023-09-05", vencimento: null,          status: "INDEFERIDA" },
];

const statusCfg: Record<StatusMarca, { cls: string; icon: React.ReactNode }> = {
  REGISTRADA:  { cls: "text-green-400 bg-green-900/20 border-green-800/40",  icon: <CheckCircle size={10} /> },
  EM_ANALISE:  { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40",  icon: <Clock size={10} /> },
  OPOSICAO:    { cls: "text-red-400 bg-red-900/20 border-red-800/40",         icon: <AlertTriangle size={10} /> },
  INDEFERIDA:  { cls: "text-neutral-500 bg-neutral-800 border-neutral-700",  icon: null },
};

const Inpi: React.FC = () => (
  <div className="flex flex-col gap-6 text-white">
    <div className="flex items-center justify-between">
      <div>
        <h2 className="text-2xl font-bold">Registros INPI</h2>
        <p className="text-neutral-400 text-sm mt-1">Marcas, patentes e registros no Instituto Nacional da Propriedade Industrial.</p>
      </div>
      <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
        <Plus size={14} /> Novo Registro
      </button>
    </div>

    <div className="grid grid-cols-3 gap-4">
      <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-1"><Shield size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Registradas</p></div>
        <p className="text-2xl font-bold text-green-400">{registros.filter(r => r.status === "REGISTRADA").length}</p>
      </div>
      <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
        <p className="text-xs text-neutral-400 mb-1">Em Análise</p>
        <p className="text-2xl font-bold text-amber-400">{registros.filter(r => r.status === "EM_ANALISE").length}</p>
      </div>
      <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
        <p className="text-xs text-neutral-400 mb-1">Com Oposição</p>
        <p className="text-2xl font-bold text-red-400">{registros.filter(r => r.status === "OPOSICAO").length}</p>
      </div>
    </div>

    <div className="overflow-x-auto rounded-xl border border-neutral-800">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-neutral-800 bg-neutral-900/50">
            <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Marca</th>
            <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tipo</th>
            <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Número</th>
            <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Classes</th>
            <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Depósito</th>
            <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Vencimento</th>
            <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
          </tr>
        </thead>
        <tbody>
          {registros.map(r => {
            const cfg = statusCfg[r.status];
            return (
              <tr key={r.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-semibold">{r.marca}</td>
                <td className="px-4 py-3 text-xs text-neutral-400">{r.tipo}</td>
                <td className="px-4 py-3 font-mono text-xs text-neutral-500">{r.numero}</td>
                <td className="px-4 py-3 text-xs text-neutral-400">{r.classes}</td>
                <td className="px-4 py-3 text-xs text-neutral-500">{fmtDate(r.depositado)}</td>
                <td className="px-4 py-3 text-xs text-neutral-500">{r.vencimento ? fmtDate(r.vencimento) : "—"}</td>
                <td className="px-4 py-3"><span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>{cfg.icon}{r.status}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </div>
);

export default Inpi;
