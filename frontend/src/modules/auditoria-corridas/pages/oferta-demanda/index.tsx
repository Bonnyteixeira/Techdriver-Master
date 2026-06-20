import { TrendingUp, TrendingDown, Users, Car } from "lucide-react";
import { fmtNum } from "../../../../lib/utils";

const horas = ["00h", "02h", "04h", "06h", "08h", "10h", "12h", "14h", "16h", "18h", "20h", "22h"];
const demanda  = [12, 8, 5, 14, 62, 95, 78, 88, 72, 110, 105, 88];
const oferta   = [18, 14, 10, 20, 55, 82, 70, 80, 65, 90,  95,  80];

const maxVal = Math.max(...demanda, ...oferta);

const OfertaDemanda: React.FC = () => {
  const totalDemanda  = demanda.reduce((s, v) => s + v, 0);
  const totalOferta   = oferta.reduce((s, v) => s + v, 0);
  const taxaAtend     = Math.round((Math.min(totalDemanda, totalOferta) / totalDemanda) * 100);
  const horariosCheia = demanda.map((d, i) => ({ hora: horas[i], gap: d - oferta[i] })).filter(x => x.gap > 0).sort((a, b) => b.gap - a.gap);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Oferta × Demanda</h2>
        <p className="text-neutral-400 text-sm mt-1">Análise de equilíbrio entre corridas solicitadas e motoristas disponíveis.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Users size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Demanda (req.)</p></div>
          <p className="text-2xl font-bold text-red-400">{fmtNum(totalDemanda)}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Car size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Oferta (motoristas)</p></div>
          <p className="text-2xl font-bold text-green-400">{fmtNum(totalOferta)}</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Taxa de Atendimento</p>
          <p className="text-2xl font-bold text-blue-400">{taxaAtend}%</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Pico de Déficit</p>
          <p className="text-2xl font-bold text-amber-400">{horariosCheia[0]?.hora ?? "—"}</p>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
        <h3 className="text-sm font-semibold text-neutral-300 mb-4">Demanda vs Oferta por Hora — Hoje</h3>
        <div className="flex items-end gap-1.5 h-40">
          {horas.map((h, i) => {
            const hDem  = Math.max(4, (demanda[i] / maxVal) * 100);
            const hOfe  = Math.max(4, (oferta[i] / maxVal) * 100);
            const deficit = demanda[i] > oferta[i];
            return (
              <div key={h} className="flex-1 flex flex-col items-center gap-0.5">
                <div className="relative w-full flex items-end justify-center gap-0.5" style={{ height: "120px" }}>
                  <div className={`w-1/2 rounded-t ${deficit ? "bg-red-600/70" : "bg-blue-600/70"}`} style={{ height: `${hDem}%` }} title={`Demanda: ${demanda[i]}`} />
                  <div className="w-1/2 rounded-t bg-green-600/70" style={{ height: `${hOfe}%` }} title={`Oferta: ${oferta[i]}`} />
                </div>
                <p className="text-xs text-neutral-600">{h}</p>
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-4 mt-3 text-xs text-neutral-500">
          <span className="flex items-center gap-1"><span className="w-3 h-2 rounded bg-red-600/70 inline-block" /> Demanda</span>
          <span className="flex items-center gap-1"><span className="w-3 h-2 rounded bg-green-600/70 inline-block" /> Oferta</span>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-neutral-300 mb-3">Horários de Maior Déficit</h3>
        <div className="space-y-2">
          {horariosCheia.slice(0, 5).map(x => (
            <div key={x.hora} className="flex items-center gap-3">
              <span className="text-xs text-neutral-400 w-8">{x.hora}</span>
              <div className="flex-1 h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                <div className="h-full bg-red-500/60 rounded-full" style={{ width: `${Math.min(100, (x.gap / 30) * 100)}%` }} />
              </div>
              <span className="text-xs text-red-400 flex items-center gap-1"><TrendingUp size={10} /> +{x.gap} req.</span>
            </div>
          ))}
          {horariosCheia.length === 0 && (
            <div className="flex items-center gap-2 text-xs text-green-400"><TrendingDown size={12} /> Oferta equilibrada com demanda em todos os horários.</div>
          )}
        </div>
      </div>
    </div>
  );
};

export default OfertaDemanda;
