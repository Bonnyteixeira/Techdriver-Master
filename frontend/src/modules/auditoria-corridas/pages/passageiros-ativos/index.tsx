import { Users, TrendingUp, Star, ShoppingCart } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";

interface PassageiroAtivo {
  id: string;
  nome: string;
  cidade: string;
  corridasMes: number;
  gastoMes: number;
  avaliacao: number;
  cancelamentos: number;
  recorrencia: number;
}

const passageiros: PassageiroAtivo[] = [
  { id: "pa1", nome: "Ana Gomes",       cidade: "BH",       corridasMes: 28, gastoMes: 654.00, avaliacao: 4.9, cancelamentos: 0, recorrencia: 95 },
  { id: "pa2", nome: "Carlos Silva",    cidade: "SP",       corridasMes: 45, gastoMes: 980.50, avaliacao: 4.7, cancelamentos: 2, recorrencia: 88 },
  { id: "pa3", nome: "Lúcia Martins",   cidade: "BH",       corridasMes: 19, gastoMes: 389.00, avaliacao: 4.8, cancelamentos: 1, recorrencia: 76 },
  { id: "pa4", nome: "Roberto Alves",   cidade: "Recife",   corridasMes: 33, gastoMes: 712.80, avaliacao: 4.5, cancelamentos: 3, recorrencia: 82 },
  { id: "pa5", nome: "Fernanda Lima",   cidade: "Fortaleza",corridasMes: 22, gastoMes: 445.60, avaliacao: 4.6, cancelamentos: 1, recorrencia: 79 },
  { id: "pa6", nome: "Ricardo Costa",   cidade: "SP",       corridasMes: 38, gastoMes: 860.00, avaliacao: 4.4, cancelamentos: 5, recorrencia: 72 },
];

const PassageirosAtivos: React.FC = () => {
  const totalCorridas = passageiros.reduce((s, p) => s + p.corridasMes, 0);
  const totalGasto    = passageiros.reduce((s, p) => s + p.gastoMes, 0);
  const mediaAval     = (passageiros.reduce((s, p) => s + p.avaliacao, 0) / passageiros.length).toFixed(1);
  const mediaRecorr   = Math.round(passageiros.reduce((s, p) => s + p.recorrencia, 0) / passageiros.length);
  const maxCorridas   = Math.max(...passageiros.map(p => p.corridasMes));

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Passageiros Ativos</h2>
        <p className="text-neutral-400 text-sm mt-1">Análise do comportamento e frequência dos passageiros mais ativos.</p>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Users size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Ativos no Mês</p></div>
          <p className="text-2xl font-bold text-blue-400">{passageiros.length}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><ShoppingCart size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Gasto Total</p></div>
          <p className="text-2xl font-bold text-green-400">{fmtBRL(totalGasto)}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Star size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Avaliação Média</p></div>
          <p className="text-2xl font-bold text-amber-400">{mediaAval} ★</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className="text-neutral-400" /><p className="text-xs text-neutral-400">Taxa Recorrência</p></div>
          <p className="text-2xl font-bold">{mediaRecorr}%</p>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-neutral-300 mb-4">Ranking por Corridas — Mês</h3>
        <div className="space-y-3">
          {[...passageiros].sort((a, b) => b.corridasMes - a.corridasMes).map((p, i) => {
            const pct = (p.corridasMes / maxCorridas) * 100;
            return (
              <div key={p.id} className="flex items-center gap-3">
                <span className="text-xs text-neutral-600 w-4 text-right">{i + 1}</span>
                <div className="flex-1">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-neutral-300">{p.nome} <span className="text-neutral-600">({p.cidade})</span></span>
                    <span className="text-neutral-400">{p.corridasMes} corridas · {fmtBRL(p.gastoMes)}</span>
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
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Passageiro</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Corridas</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Gasto Mês</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Avaliação</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Cancelamentos</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Recorrência</th>
            </tr>
          </thead>
          <tbody>
            {[...passageiros].sort((a, b) => b.corridasMes - a.corridasMes).map(p => (
              <tr key={p.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3">
                  <p className="font-medium">{p.nome}</p>
                  <p className="text-xs text-neutral-500">{p.cidade}</p>
                </td>
                <td className="px-4 py-3 text-right font-bold">{p.corridasMes}</td>
                <td className="px-4 py-3 text-right text-green-400 font-semibold">{fmtBRL(p.gastoMes)}</td>
                <td className="px-4 py-3 text-right text-amber-400">{p.avaliacao.toFixed(1)} ★</td>
                <td className="px-4 py-3 text-right"><span className={p.cancelamentos === 0 ? "text-green-400" : p.cancelamentos > 3 ? "text-red-400" : "text-amber-400"}>{p.cancelamentos}</span></td>
                <td className="px-4 py-3 text-right"><span className={p.recorrencia >= 80 ? "text-green-400" : p.recorrencia >= 70 ? "text-amber-400" : "text-red-400"}>{p.recorrencia}%</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default PassageirosAtivos;
