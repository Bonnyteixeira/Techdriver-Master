import { Zap, TrendingUp, TrendingDown, Clock } from "lucide-react";

interface HoraDinamica {
  hora: string;
  multiplicador: number;
  corridasEsperadas: number;
  motoristasNecessarios: number;
}

const horarios: HoraDinamica[] = [
  { hora: "00h", multiplicador: 1.0, corridasEsperadas: 45,  motoristasNecessarios: 18 },
  { hora: "03h", multiplicador: 1.0, corridasEsperadas: 22,  motoristasNecessarios: 10 },
  { hora: "06h", multiplicador: 1.2, corridasEsperadas: 68,  motoristasNecessarios: 24 },
  { hora: "07h", multiplicador: 1.8, corridasEsperadas: 142, motoristasNecessarios: 52 },
  { hora: "08h", multiplicador: 2.1, corridasEsperadas: 198, motoristasNecessarios: 71 },
  { hora: "09h", multiplicador: 1.5, corridasEsperadas: 120, motoristasNecessarios: 44 },
  { hora: "12h", multiplicador: 1.4, corridasEsperadas: 105, motoristasNecessarios: 40 },
  { hora: "13h", multiplicador: 1.3, corridasEsperadas: 98,  motoristasNecessarios: 37 },
  { hora: "17h", multiplicador: 2.3, corridasEsperadas: 215, motoristasNecessarios: 78 },
  { hora: "18h", multiplicador: 2.5, corridasEsperadas: 240, motoristasNecessarios: 89 },
  { hora: "19h", multiplicador: 2.0, corridasEsperadas: 180, motoristasNecessarios: 67 },
  { hora: "22h", multiplicador: 1.6, corridasEsperadas: 130, motoristasNecessarios: 48 },
];

const multCor = (m: number) => m >= 2.0 ? "text-red-400" : m >= 1.5 ? "text-amber-400" : "text-green-400";
const multBg  = (m: number) => m >= 2.0 ? "bg-red-500" : m >= 1.5 ? "bg-amber-500" : "bg-green-500";

const DinamicaAuditoria: React.FC = () => {
  const picoPeriodo = horarios.reduce((a, b) => a.multiplicador > b.multiplicador ? a : b);
  const mediaMult   = (horarios.reduce((s, h) => s + h.multiplicador, 0) / horarios.length).toFixed(2);
  const totalCorridas = horarios.reduce((s, h) => s + h.corridasEsperadas, 0);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Dinâmica de Preços</h2>
        <p className="text-neutral-400 text-sm mt-1">Auditoria dos multiplicadores de preço aplicados ao longo do dia.</p>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Zap size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Pico do Dia</p></div>
          <p className="text-2xl font-bold text-red-400">{picoPeriodo.multiplicador.toFixed(1)}x</p>
          <p className="text-xs text-neutral-600">{picoPeriodo.hora}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Média do Dia</p>
          <p className="text-2xl font-bold text-amber-400">{mediaMult}x</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Janelas de Pico</p></div>
          <p className="text-2xl font-bold text-blue-400">{horarios.filter(h => h.multiplicador >= 2.0).length}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Corridas Esperadas</p>
          <p className="text-2xl font-bold">{totalCorridas.toLocaleString("pt-BR")}</p>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-neutral-300 mb-4">Multiplicadores por Horário</h3>
        <div className="flex items-end gap-1 h-28">
          {horarios.map((h, i) => {
            const pct = (h.multiplicador / 2.5) * 100;
            return (
              <div key={i} className="flex-1 flex flex-col items-center gap-0.5">
                <span className={`text-[9px] font-bold ${multCor(h.multiplicador)}`}>{h.multiplicador.toFixed(1)}</span>
                <div className="flex-1 flex items-end w-full">
                  <div className={`w-full ${multBg(h.multiplicador)} rounded-t`} style={{ height: `${pct}%` }} />
                </div>
                <span className="text-[9px] text-neutral-600">{h.hora}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Horário</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Multiplicador</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Corridas Esperadas</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Motoristas Necessários</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Intensidade</th>
            </tr>
          </thead>
          <tbody>
            {horarios.map(h => (
              <tr key={h.hora} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-2.5 font-semibold">{h.hora}</td>
                <td className={`px-4 py-2.5 text-right font-bold text-lg ${multCor(h.multiplicador)}`}>{h.multiplicador.toFixed(1)}x</td>
                <td className="px-4 py-2.5 text-right">{h.corridasEsperadas}</td>
                <td className="px-4 py-2.5 text-right text-neutral-400">{h.motoristasNecessarios}</td>
                <td className="px-4 py-2.5">
                  <div className="h-2 bg-neutral-800 rounded-full w-24 overflow-hidden">
                    <div className={`h-full ${multBg(h.multiplicador)} rounded-full`} style={{ width: `${(h.multiplicador / 2.5) * 100}%` }} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DinamicaAuditoria;
