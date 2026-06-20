import { useState } from "react";
import { Download, TrendingDown } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";

interface Imposto {
  nome: string;
  base: number;
  aliquota: number;
  valor: number;
  vencimento: string;
  regime: string;
}

const impostos: Imposto[] = [
  { nome: "ISS",          base: 295000, aliquota: 3.00, valor: 8850,  vencimento: "2026-07-05", regime: "Simples / Declaração" },
  { nome: "PIS",          base: 295000, aliquota: 0.65, valor: 1918,  vencimento: "2026-07-15", regime: "Cumulativo" },
  { nome: "COFINS",       base: 295000, aliquota: 3.00, valor: 8850,  vencimento: "2026-07-15", regime: "Cumulativo" },
  { nome: "CSLL",         base: 51680,  aliquota: 9.00, valor: 4651,  vencimento: "2026-07-31", regime: "Lucro Presumido" },
  { nome: "IRPJ",         base: 51680,  aliquota: 15.0, valor: 7752,  vencimento: "2026-07-31", regime: "Lucro Presumido" },
  { nome: "INSS Empresa", base: 32000,  aliquota: 20.0, valor: 6400,  vencimento: "2026-07-07", regime: "CLT" },
  { nome: "FGTS",         base: 32000,  aliquota: 8.00, valor: 2560,  vencimento: "2026-07-07", regime: "CLT" },
];

const RelatoriosImpostos: React.FC = () => {
  const [mesRef] = useState("Jun/2026");
  const totalImpostos = impostos.reduce((s, i) => s + i.valor, 0);
  const cargaEfetiva  = ((totalImpostos / 295000) * 100).toFixed(1);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Relatórios de Impostos</h2>
          <p className="text-neutral-400 text-sm mt-1">Acompanhamento de tributos e cálculos automáticos — {mesRef}.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 transition-all">
          <Download size={14} /> Exportar PDF
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingDown size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Total Impostos</p></div>
          <p className="text-2xl font-bold text-red-400">{fmtBRL(totalImpostos)}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Carga Tributária</p>
          <p className="text-2xl font-bold text-amber-400">{cargaEfetiva}%</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Base de Cálculo</p>
          <p className="text-2xl font-bold">{fmtBRL(295000)}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tributo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Regime</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Base (R$)</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Alíquota</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Valor</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Vencimento</th>
            </tr>
          </thead>
          <tbody>
            {impostos.map((imp, i) => (
              <tr key={i} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-semibold">{imp.nome}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{imp.regime}</td>
                <td className="px-4 py-3 text-right text-neutral-300">{fmtBRL(imp.base)}</td>
                <td className="px-4 py-3 text-right text-neutral-400">{imp.aliquota.toFixed(2)}%</td>
                <td className="px-4 py-3 text-right text-red-400 font-semibold">{fmtBRL(imp.valor)}</td>
                <td className="px-4 py-3 text-neutral-400 text-xs">{new Date(imp.vencimento).toLocaleDateString("pt-BR")}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-neutral-600 bg-neutral-800/30">
              <td className="px-4 py-3 font-bold" colSpan={4}>TOTAL</td>
              <td className="px-4 py-3 text-right font-bold text-red-400">{fmtBRL(totalImpostos)}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default RelatoriosImpostos;
