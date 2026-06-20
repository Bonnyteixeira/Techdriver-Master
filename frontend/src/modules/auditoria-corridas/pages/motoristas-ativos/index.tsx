import { Car, TrendingUp, Star, Clock } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";

interface MotoristaAtivo {
  id: string;
  nome: string;
  cidade: string;
  corridasMes: number;
  receitaMes: number;
  avaliacao: number;
  tempoOnline: number;
  cancelamentos: number;
  variacao: number;
}

const motoristas: MotoristaAtivo[] = [
  { id: "m1",  nome: "Carlos Oliveira",  cidade: "BH",       corridasMes: 312, receitaMes: 9856, avaliacao: 4.9, tempoOnline: 180, cancelamentos: 2,  variacao: +8.2 },
  { id: "m2",  nome: "Ana Paula Souza",  cidade: "BH",       corridasMes: 278, receitaMes: 8321, avaliacao: 4.7, tempoOnline: 165, cancelamentos: 5,  variacao: +3.1 },
  { id: "m3",  nome: "Pedro Santos",     cidade: "SP",       corridasMes: 398, receitaMes: 12440,avaliacao: 4.8, tempoOnline: 210, cancelamentos: 4,  variacao: +15.3 },
  { id: "m4",  nome: "Maria Lima",       cidade: "SP",       corridasMes: 421, receitaMes: 13205,avaliacao: 4.6, tempoOnline: 225, cancelamentos: 8,  variacao: +12.1 },
  { id: "m5",  nome: "João Costa",       cidade: "Recife",   corridasMes: 245, receitaMes: 7280, avaliacao: 4.5, tempoOnline: 140, cancelamentos: 12, variacao: -2.4 },
  { id: "m6",  nome: "Lúcia Martins",    cidade: "Fortaleza",corridasMes: 189, receitaMes: 5940, avaliacao: 5.0, tempoOnline: 120, cancelamentos: 0,  variacao: +22.5 },
  { id: "m7",  nome: "Roberto Alves",    cidade: "Natal",    corridasMes: 165, receitaMes: 4890, avaliacao: 4.4, tempoOnline: 105, cancelamentos: 9,  variacao: -5.1 },
];

const MotoristasAtivos: React.FC = () => {
  const totalCorridas = motoristas.reduce((s, m) => s + m.corridasMes, 0);
  const totalReceita  = motoristas.reduce((s, m) => s + m.receitaMes, 0);
  const mediaAval     = (motoristas.reduce((s, m) => s + m.avaliacao, 0) / motoristas.length).toFixed(1);
  const maxCorridas   = Math.max(...motoristas.map(m => m.corridasMes));

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Motoristas Ativos</h2>
        <p className="text-neutral-400 text-sm mt-1">Análise de desempenho dos motoristas no mês atual.</p>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Car size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Total Motoristas</p></div>
          <p className="text-2xl font-bold text-blue-400">{motoristas.length}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Corridas Mês</p></div>
          <p className="text-2xl font-bold text-green-400">{totalCorridas.toLocaleString("pt-BR")}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Receita Mês</p>
          <p className="text-2xl font-bold">{fmtBRL(totalReceita)}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Star size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Avaliação Média</p></div>
          <p className="text-2xl font-bold text-amber-400">{mediaAval} ★</p>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-neutral-300 mb-4">Ranking de Corridas — Mês Atual</h3>
        <div className="space-y-3">
          {[...motoristas].sort((a, b) => b.corridasMes - a.corridasMes).map((m, i) => {
            const pct = (m.corridasMes / maxCorridas) * 100;
            return (
              <div key={m.id} className="flex items-center gap-3">
                <span className="text-xs text-neutral-600 w-4 text-right">{i + 1}</span>
                <div className="flex-1">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-neutral-300">{m.nome} <span className="text-neutral-600">({m.cidade})</span></span>
                    <span className="text-neutral-400">{m.corridasMes} corridas</span>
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
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Motorista</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Corridas</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Receita</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Avaliação</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Cancelamentos</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Variação</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Online (h)</th>
            </tr>
          </thead>
          <tbody>
            {[...motoristas].sort((a, b) => b.corridasMes - a.corridasMes).map(m => (
              <tr key={m.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3">
                  <p className="font-medium">{m.nome}</p>
                  <p className="text-xs text-neutral-500">{m.cidade}</p>
                </td>
                <td className="px-4 py-3 text-right font-bold">{m.corridasMes}</td>
                <td className="px-4 py-3 text-right text-green-400 font-semibold">{fmtBRL(m.receitaMes)}</td>
                <td className="px-4 py-3 text-right text-amber-400">{m.avaliacao.toFixed(1)} ★</td>
                <td className="px-4 py-3 text-right"><span className={m.cancelamentos > 8 ? "text-red-400" : m.cancelamentos > 4 ? "text-amber-400" : "text-green-400"}>{m.cancelamentos}</span></td>
                <td className="px-4 py-3 text-right"><span className={m.variacao >= 0 ? "text-green-400" : "text-red-400"}>{m.variacao >= 0 ? "+" : ""}{m.variacao.toFixed(1)}%</span></td>
                <td className="px-4 py-3 text-right text-neutral-400 flex items-center justify-end gap-1"><Clock size={10} />{m.tempoOnline}h</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default MotoristasAtivos;
