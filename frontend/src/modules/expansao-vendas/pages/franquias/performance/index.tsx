import { TrendingUp, TrendingDown, Star, Car } from "lucide-react";
import { fmtBRL, fmtNum } from "../../../../../lib/utils";

interface FranquiaPerf {
  id: string;
  nome: string;
  cidade: string;
  corridas: number;
  receita: number;
  avaliacao: number;
  motoristasAtivos: number;
  crescimento: number;
}

const franquias: FranquiaPerf[] = [
  { id: "f1", nome: "TechDriver SP Norte", cidade: "São Paulo/SP",      corridas: 538, receita: 8070, avaliacao: 4.8, motoristasAtivos: 42, crescimento: 12.3 },
  { id: "f2", nome: "TechDriver BH",       cidade: "Belo Horizonte/MG", corridas: 412, receita: 6180, avaliacao: 4.7, motoristasAtivos: 31, crescimento: 7.1 },
  { id: "f3", nome: "TechDriver Campinas", cidade: "Campinas/SP",       corridas: 289, receita: 4335, avaliacao: 4.6, motoristasAtivos: 22, crescimento: 15.8 },
  { id: "f4", nome: "TechDriver Goiânia",  cidade: "Goiânia/GO",        corridas: 201, receita: 3015, avaliacao: 4.4, motoristasAtivos: 15, crescimento: -3.2 },
  { id: "f5", nome: "TechDriver Salvador", cidade: "Salvador/BA",       corridas: 175, receita: 2625, avaliacao: 4.5, motoristasAtivos: 12, crescimento: 5.6 },
];

const totalCorridas = franquias.reduce((s, f) => s + f.corridas, 0);
const totalReceita  = franquias.reduce((s, f) => s + f.receita, 0);
const mediaAval     = (franquias.reduce((s, f) => s + f.avaliacao, 0) / franquias.length).toFixed(1);
const maxCorridas   = Math.max(...franquias.map(f => f.corridas));

const Performance: React.FC = () => {
  const ranking = [...franquias].sort((a, b) => b.corridas - a.corridas);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Performance das Franquias</h2>
        <p className="text-neutral-400 text-sm mt-1">KPIs e métricas operacionais por unidade — Jun/2026.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Car size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Corridas Total</p></div>
          <p className="text-2xl font-bold text-blue-400">{fmtNum(totalCorridas)}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Receita Total</p></div>
          <p className="text-2xl font-bold text-green-400">{fmtBRL(totalReceita)}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Star size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Avaliação Média</p></div>
          <p className="text-2xl font-bold text-amber-400">{mediaAval} ★</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Unidades</p>
          <p className="text-2xl font-bold">{franquias.length}</p>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-neutral-300 mb-4">Corridas por Franquia — Ranking</h3>
        <div className="space-y-3">
          {ranking.map((f, i) => {
            const pct = (f.corridas / maxCorridas) * 100;
            return (
              <div key={f.id} className="flex items-center gap-3">
                <span className="text-xs text-neutral-600 w-4 text-right">{i + 1}</span>
                <div className="flex-1">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-neutral-300">{f.nome}</span>
                    <span className="text-neutral-400">{fmtNum(f.corridas)} corridas</span>
                  </div>
                  <div className="h-2 bg-neutral-800 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Franquia</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Cidade</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Corridas</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Receita</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Motoristas</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Avaliação</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Crescim.</th>
            </tr>
          </thead>
          <tbody>
            {franquias.map(f => (
              <tr key={f.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-medium">{f.nome}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{f.cidade}</td>
                <td className="px-4 py-3 text-right">{fmtNum(f.corridas)}</td>
                <td className="px-4 py-3 text-right text-green-400">{fmtBRL(f.receita)}</td>
                <td className="px-4 py-3 text-right text-neutral-300">{f.motoristasAtivos}</td>
                <td className="px-4 py-3 text-right text-amber-400">{f.avaliacao.toFixed(1)} ★</td>
                <td className="px-4 py-3 text-right">
                  <span className={`flex items-center justify-end gap-1 text-xs font-semibold ${f.crescimento >= 0 ? "text-green-400" : "text-red-400"}`}>
                    {f.crescimento >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                    {f.crescimento >= 0 ? "+" : ""}{f.crescimento.toFixed(1)}%
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Performance;
