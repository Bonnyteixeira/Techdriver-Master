import { Clock, TrendingDown, AlertCircle } from "lucide-react";

const faixas = [
  { label: "< 2 min",   qtd: 1420, cor: "bg-green-600"  },
  { label: "2–5 min",   qtd: 2830, cor: "bg-blue-600"   },
  { label: "5–10 min",  qtd: 980,  cor: "bg-amber-600"  },
  { label: "10–15 min", qtd: 210,  cor: "bg-orange-600" },
  { label: "> 15 min",  qtd: 68,   cor: "bg-red-600"    },
];

const porBairro = [
  { bairro: "Savassi",         media: 2.8 },
  { bairro: "Centro",          media: 3.4 },
  { bairro: "Lourdes",         media: 2.1 },
  { bairro: "Pampulha",        media: 5.7 },
  { bairro: "Barreiro",        media: 8.2 },
  { bairro: "Venda Nova",      media: 9.1 },
];

const total = faixas.reduce((s, f) => s + f.qtd, 0);
const mediaGeral = 3.7;
const maxMedia = Math.max(...porBairro.map(b => b.media));

const TempoEspera: React.FC = () => {
  const acima10 = faixas.filter(f => f.label.includes("10") || f.label.includes("15")).reduce((s, f) => s + f.qtd, 0);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Tempo de Espera</h2>
        <p className="text-neutral-400 text-sm mt-1">Distribuição e análise do tempo de espera por passageiro.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Média Geral</p></div>
          <p className="text-2xl font-bold text-green-400">{mediaGeral} min</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><AlertCircle size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Esperas {">"} 10 min</p></div>
          <p className="text-2xl font-bold text-amber-400">{acima10}</p>
          <p className="text-xs text-neutral-500">{((acima10 / total) * 100).toFixed(1)}% do total</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Total Avaliados</p>
          <p className="text-2xl font-bold">{total.toLocaleString("pt-BR")}</p>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-neutral-300 mb-4">Distribuição por Faixa de Espera</h3>
        <div className="space-y-3">
          {faixas.map(f => {
            const pct = Math.round((f.qtd / total) * 100);
            return (
              <div key={f.label} className="flex items-center gap-3">
                <span className="text-xs text-neutral-400 w-20 flex-shrink-0">{f.label}</span>
                <div className="flex-1 h-5 bg-neutral-800 rounded-full overflow-hidden">
                  <div className={`h-full ${f.cor} rounded-full flex items-center justify-end pr-2`} style={{ width: `${Math.max(8, pct)}%` }}>
                    <span className="text-xs font-semibold text-white/80">{pct}%</span>
                  </div>
                </div>
                <span className="text-xs text-neutral-500 w-12 text-right">{f.qtd.toLocaleString("pt-BR")}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-neutral-300 mb-4">Tempo Médio por Região — Atenção Regiões Críticas</h3>
        <div className="space-y-2">
          {[...porBairro].sort((a, b) => b.media - a.media).map(b => {
            const pct = (b.media / maxMedia) * 100;
            const critico = b.media >= 7;
            return (
              <div key={b.bairro} className="flex items-center gap-3">
                <span className="text-xs text-neutral-400 w-24 flex-shrink-0">{b.bairro}</span>
                <div className="flex-1 h-2 bg-neutral-800 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${critico ? "bg-red-500/70" : b.media >= 4 ? "bg-amber-500/70" : "bg-green-500/70"}`} style={{ width: `${pct}%` }} />
                </div>
                <span className={`text-xs w-12 text-right font-semibold ${critico ? "text-red-400" : b.media >= 4 ? "text-amber-400" : "text-green-400"}`}>{b.media} min</span>
                {critico && <TrendingDown size={12} className="text-red-400" />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default TempoEspera;
