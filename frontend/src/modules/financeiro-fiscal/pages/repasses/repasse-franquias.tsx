import { useState } from "react";
import { CheckCircle, Clock, TrendingUp } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";

interface RepasseFranquia {
  id: string;
  nome: string;
  cidade: string;
  corridasNoMes: number;
  valorBruto: number;
  valorRoyalty: number;
  valorRepasse: number;
  status: "PENDENTE" | "PROCESSADO";
}

const mockRepasses: RepasseFranquia[] = [
  { id: "f1", nome: "TechDriver BH",        cidade: "Belo Horizonte/MG", corridasNoMes: 412, valorBruto: 6180, valorRoyalty: 494,  valorRepasse: 3977, status: "PENDENTE" },
  { id: "f2", nome: "TechDriver SP Norte",   cidade: "São Paulo/SP",      corridasNoMes: 538, valorBruto: 8070, valorRoyalty: 646,  valorRepasse: 5199, status: "PROCESSADO" },
  { id: "f3", nome: "TechDriver Campinas",   cidade: "Campinas/SP",       corridasNoMes: 289, valorBruto: 4335, valorRoyalty: 347,  valorRepasse: 2793, status: "PENDENTE" },
  { id: "f4", nome: "TechDriver Goiânia",    cidade: "Goiânia/GO",        corridasNoMes: 201, valorBruto: 3015, valorRoyalty: 241,  valorRepasse: 1941, status: "PROCESSADO" },
  { id: "f5", nome: "TechDriver Salvador",   cidade: "Salvador/BA",       corridasNoMes: 175, valorBruto: 2625, valorRoyalty: 210,  valorRepasse: 1690, status: "PENDENTE" },
];

const RepasseFranquias: React.FC = () => {
  const [repasses, setRepasses] = useState<RepasseFranquia[]>(mockRepasses);
  const [processando, setProcessando] = useState<string | null>(null);

  const processar = (id: string) => {
    setProcessando(id);
    setTimeout(() => {
      setRepasses(prev => prev.map(r => r.id === id ? { ...r, status: "PROCESSADO" } : r));
      setProcessando(null);
    }, 800);
  };

  const totalPendente   = repasses.filter(r => r.status === "PENDENTE").reduce((s, r) => s + r.valorRepasse, 0);
  const totalRoyalties  = repasses.reduce((s, r) => s + r.valorRoyalty, 0);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Repasse Franquias</h2>
        <p className="text-neutral-400 text-sm mt-1">Controle financeiro dos repasses às unidades franqueadas.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Pendente</p></div>
          <p className="text-2xl font-bold text-amber-400">{fmtBRL(totalPendente)}</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Royalties Gerados</p></div>
          <p className="text-2xl font-bold text-blue-400">{fmtBRL(totalRoyalties)}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Franquias</p>
          <p className="text-2xl font-bold">{repasses.length}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Franqueado</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Cidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Corridas</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Valor Bruto</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Royalty (8%)</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Repasse</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ação</th>
            </tr>
          </thead>
          <tbody>
            {repasses.map(r => (
              <tr key={r.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-medium">{r.nome}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{r.cidade}</td>
                <td className="px-4 py-3 text-neutral-300">{r.corridasNoMes}</td>
                <td className="px-4 py-3 text-right">{fmtBRL(r.valorBruto)}</td>
                <td className="px-4 py-3 text-right text-blue-400">- {fmtBRL(r.valorRoyalty)}</td>
                <td className="px-4 py-3 text-right text-green-400 font-semibold">{fmtBRL(r.valorRepasse)}</td>
                <td className="px-4 py-3">
                  {r.status === "PROCESSADO"
                    ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border text-green-400 bg-green-900/20 border-green-800/40"><CheckCircle size={11} /> Processado</span>
                    : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border text-amber-400 bg-amber-900/20 border-amber-800/40"><Clock size={11} /> Pendente</span>
                  }
                </td>
                <td className="px-4 py-3">
                  {r.status === "PENDENTE" && (
                    <button onClick={() => processar(r.id)} disabled={processando === r.id} className="px-2 py-1 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-500 disabled:opacity-40 transition-all">
                      {processando === r.id ? "..." : "Processar"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default RepasseFranquias;
