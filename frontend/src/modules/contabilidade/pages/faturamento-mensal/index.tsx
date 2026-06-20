import { fmtBRL } from "../../../../lib/utils";

const meses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const faturamento = [38200, 41500, 45800, 43200, 52700, 61300, 0, 0, 0, 0, 0, 0];
const impostos    = [3056, 3320, 3664, 3456, 4216, 4904, 0, 0, 0, 0, 0, 0];

const FaturamentoMensal: React.FC = () => {
  const maxVal      = Math.max(...faturamento.filter(v => v > 0));
  const totalBruto  = faturamento.reduce((s, v) => s + v, 0);
  const totalImposto = impostos.reduce((s, v) => s + v, 0);
  const totalLiquido = totalBruto - totalImposto;
  const mediaTicket  = totalBruto / faturamento.filter(v => v > 0).length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Faturamento Mensal</h2>
        <p className="text-neutral-400 text-sm mt-1">Análise de receitas mensais e visão consolidada — 2026.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Receita Bruta</p>
          <p className="text-xl font-bold text-green-400">{fmtBRL(totalBruto)}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Impostos</p>
          <p className="text-xl font-bold text-red-400">- {fmtBRL(totalImposto)}</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Receita Líquida</p>
          <p className="text-xl font-bold text-blue-400">{fmtBRL(totalLiquido)}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Média Mensal</p>
          <p className="text-xl font-bold">{fmtBRL(mediaTicket)}</p>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
        <h3 className="text-sm font-semibold text-neutral-300 mb-4">Faturamento x Impostos — 2026</h3>
        <div className="flex items-end gap-2 h-40">
          {meses.map((m, i) => {
            const fat   = faturamento[i];
            const imp   = impostos[i];
            const hFat  = fat > 0 ? Math.max(8, (fat / maxVal) * 100) : 0;
            const hImp  = imp > 0 ? Math.max(4, (imp / maxVal) * 100) : 0;
            return (
              <div key={m} className="flex-1 flex flex-col items-center gap-1">
                <div className="relative w-full flex items-end justify-center gap-0.5" style={{ height: "120px" }}>
                  <div className="w-1/2 rounded-t bg-blue-600 opacity-80" style={{ height: `${hFat}%` }} title={fmtBRL(fat)} />
                  <div className="w-1/2 rounded-t bg-red-600 opacity-60" style={{ height: `${hImp}%` }} title={fmtBRL(imp)} />
                </div>
                <p className="text-xs text-neutral-500">{m}</p>
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-4 mt-3 text-xs text-neutral-500">
          <span className="flex items-center gap-1"><span className="w-3 h-2 rounded bg-blue-600 inline-block" /> Faturamento</span>
          <span className="flex items-center gap-1"><span className="w-3 h-2 rounded bg-red-600 opacity-60 inline-block" /> Impostos</span>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Mês</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Bruto</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Impostos (~8%)</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Líquido</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Var. %</th>
            </tr>
          </thead>
          <tbody>
            {faturamento.map((fat, i) => {
              if (fat === 0) return null;
              const liq = fat - impostos[i];
              const prev = i > 0 && faturamento[i - 1] > 0 ? faturamento[i - 1] : null;
              const var_ = prev ? ((fat - prev) / prev * 100).toFixed(1) : null;
              return (
                <tr key={meses[i]} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-medium">{meses[i]}/2026</td>
                  <td className="px-4 py-3 text-right">{fmtBRL(fat)}</td>
                  <td className="px-4 py-3 text-right text-red-400">- {fmtBRL(impostos[i])}</td>
                  <td className="px-4 py-3 text-right text-green-400 font-semibold">{fmtBRL(liq)}</td>
                  <td className="px-4 py-3 text-right">
                    {var_ ? <span className={parseFloat(var_) >= 0 ? "text-green-400" : "text-red-400"}>{parseFloat(var_) >= 0 ? "+" : ""}{var_}%</span> : <span className="text-neutral-600">—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default FaturamentoMensal;
