import { useState } from "react";
import { TrendingUp, Target, AlertTriangle } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";

interface CenarioProjecao {
  label: string;
  crescimento: number;
  cor: string;
}

const cenarios: CenarioProjecao[] = [
  { label: "Pessimista", crescimento: 0.05, cor: "text-red-400" },
  { label: "Base",       crescimento: 0.12, cor: "text-blue-400" },
  { label: "Otimista",   crescimento: 0.22, cor: "text-green-400" },
];

const receitaJunho = 295000;
const mesesFuturos = ["Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const Projecoes: React.FC = () => {
  const [cenarioIdx, setCenarioIdx] = useState(1);
  const cenario = cenarios[cenarioIdx];
  const taxaMensal = Math.pow(1 + cenario.crescimento, 1 / 12) - 1;

  const projecoes = mesesFuturos.map((mes, i) => ({
    mes,
    valor: receitaJunho * Math.pow(1 + taxaMensal, i + 1),
  }));

  const receitaAnualProjetada = projecoes.reduce((s, p) => s + p.valor, receitaJunho * 6);
  const maxVal = Math.max(...projecoes.map(p => p.valor));

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Projeções Financeiras</h2>
        <p className="text-neutral-400 text-sm mt-1">Simulação de crescimento baseada em dados reais de Jun/2026.</p>
      </div>

      {/* Seletor cenário */}
      <div className="flex gap-2">
        {cenarios.map((c, i) => (
          <button key={c.label} onClick={() => setCenarioIdx(i)} className={`px-4 py-2 text-sm rounded-lg border transition-all ${cenarioIdx === i ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
            {c.label} (+{(c.crescimento * 100).toFixed(0)}%/ano)
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Target size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Base (Jun/2026)</p></div>
          <p className="text-2xl font-bold">{fmtBRL(receitaJunho)}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className={cenario.cor} /><p className="text-xs text-neutral-400">Dez/2026 {cenario.label}</p></div>
          <p className={`text-2xl font-bold ${cenario.cor}`}>{fmtBRL(projecoes[5].valor)}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><AlertTriangle size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Total 2026 (est.)</p></div>
          <p className="text-2xl font-bold text-amber-400">{fmtBRL(receitaAnualProjetada)}</p>
        </div>
      </div>

      {/* Gráfico */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
        <h3 className="text-sm font-semibold text-neutral-300 mb-4">Projeção Jul–Dez 2026 — Cenário {cenario.label}</h3>
        <div className="flex items-end gap-3 h-40">
          {projecoes.map(p => {
            const height = Math.max(8, (p.valor / maxVal) * 100);
            return (
              <div key={p.mes} className="flex-1 flex flex-col items-center gap-1">
                <p className="text-xs text-neutral-500 mb-1">{fmtBRL(p.valor).replace("R$ ", "R$")}</p>
                <div className="relative w-full flex items-end justify-center" style={{ height: "100px" }}>
                  <div className="w-full rounded-t bg-blue-600 opacity-80" style={{ height: `${height}%` }} />
                </div>
                <p className="text-xs text-neutral-500">{p.mes}</p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-amber-900/10 border border-amber-800/30 rounded-xl p-4 text-xs text-amber-300/80">
        <strong>Aviso:</strong> Projeções são estimativas baseadas em taxa de crescimento constante e não garantem resultados futuros. Considere fatores externos como sazonalidade e expansão de mercado.
      </div>
    </div>
  );
};

export default Projecoes;
