import { Clock, TrendingDown, TrendingUp } from "lucide-react";

interface ZonaEspera {
  id: string;
  zona: string;
  mediaMin: number;
  variacao: number;
  corridas: number;
}

const zonas: ZonaEspera[] = [
  { id: "z1", zona: "Centro BH",       mediaMin: 3.2, variacao: -0.4, corridas: 142 },
  { id: "z2", zona: "Savassi BH",      mediaMin: 2.8, variacao: -0.2, corridas: 98 },
  { id: "z3", zona: "Paulista SP",     mediaMin: 4.1, variacao: +0.6, corridas: 210 },
  { id: "z4", zona: "Pinheiros SP",    mediaMin: 3.7, variacao: -0.1, corridas: 165 },
  { id: "z5", zona: "Barra Funda SP",  mediaMin: 7.2, variacao: +2.1, corridas: 87 },
  { id: "z6", zona: "Boa Viagem PE",   mediaMin: 5.1, variacao: +0.8, corridas: 73 },
  { id: "z7", zona: "Petrópolis RN",   mediaMin: 4.4, variacao: +0.3, corridas: 54 },
  { id: "z8", zona: "Aldeota CE",      mediaMin: 3.9, variacao: -0.5, corridas: 89 },
];

const faixas = [
  { label: "< 2 min",    min: 0, max: 2,  cor: "bg-green-500" },
  { label: "2 – 4 min",  min: 2, max: 4,  cor: "bg-blue-500" },
  { label: "4 – 6 min",  min: 4, max: 6,  cor: "bg-amber-500" },
  { label: "6 – 8 min",  min: 6, max: 8,  cor: "bg-orange-500" },
  { label: "> 8 min",    min: 8, max: 99, cor: "bg-red-500" },
];

const corTempo = (m: number) => m >= 7 ? "text-red-400" : m >= 4 ? "text-amber-400" : "text-green-400";

const MediaEspera: React.FC = () => {
  const totalCorridas = zonas.reduce((s, z) => s + z.corridas, 0);
  const mediaGeral    = (zonas.reduce((s, z) => s + z.mediaMin * z.corridas, 0) / totalCorridas).toFixed(1);
  const piores        = [...zonas].sort((a, b) => b.mediaMin - a.mediaMin).slice(0, 3);

  const faixaContagem = faixas.map(f => ({
    ...f,
    qtd: zonas.filter(z => z.mediaMin >= f.min && z.mediaMin < f.max).length,
  }));
  const maxFaixa = Math.max(...faixaContagem.map(f => f.qtd));

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Média de Espera</h2>
        <p className="text-neutral-400 text-sm mt-1">Tempo médio de espera do passageiro até aceite do motorista — agora.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Média Geral</p></div>
          <p className={`text-2xl font-bold ${corTempo(parseFloat(mediaGeral))}`}>{mediaGeral} min</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Pior Zona</p>
          <p className="text-lg font-bold text-red-400">{piores[0]?.zona}</p>
          <p className="text-xs text-neutral-600">{piores[0]?.mediaMin.toFixed(1)} min</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Zonas Críticas (≥7min)</p>
          <p className="text-2xl font-bold text-red-400">{zonas.filter(z => z.mediaMin >= 7).length}</p>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-neutral-300 mb-4">Distribuição por Faixa de Espera</h3>
        <div className="space-y-3">
          {faixaContagem.map(f => (
            <div key={f.label} className="flex items-center gap-3">
              <span className="text-xs text-neutral-400 w-16">{f.label}</span>
              <div className="flex-1 h-4 bg-neutral-800 rounded-full overflow-hidden">
                <div className={`h-full ${f.cor} rounded-full`} style={{ width: maxFaixa > 0 ? `${(f.qtd / maxFaixa) * 100}%` : "0%" }} />
              </div>
              <span className="text-xs text-neutral-400 w-12 text-right">{f.qtd} zonas</span>
            </div>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Zona</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Média Espera</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Variação</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Corridas/h</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
            </tr>
          </thead>
          <tbody>
            {zonas.sort((a, b) => b.mediaMin - a.mediaMin).map(z => (
              <tr key={z.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-medium">{z.zona}</td>
                <td className={`px-4 py-3 text-right font-bold ${corTempo(z.mediaMin)}`}>{z.mediaMin.toFixed(1)} min</td>
                <td className="px-4 py-3 text-right">
                  <span className={`flex items-center justify-end gap-1 text-xs ${z.variacao > 0 ? "text-red-400" : "text-green-400"}`}>
                    {z.variacao > 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                    {z.variacao > 0 ? "+" : ""}{z.variacao.toFixed(1)} min
                  </span>
                </td>
                <td className="px-4 py-3 text-right text-neutral-400">{z.corridas}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${z.mediaMin >= 7 ? "text-red-400 bg-red-900/20 border-red-800/40" : z.mediaMin >= 4 ? "text-amber-400 bg-amber-900/20 border-amber-800/40" : "text-green-400 bg-green-900/20 border-green-800/40"}`}>
                    {z.mediaMin >= 7 ? "Crítico" : z.mediaMin >= 4 ? "Atenção" : "Normal"}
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

export default MediaEspera;
