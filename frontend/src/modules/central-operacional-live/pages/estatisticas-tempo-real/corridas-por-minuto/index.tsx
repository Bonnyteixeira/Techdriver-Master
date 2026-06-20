import { useState, useEffect } from "react";
import { Activity, RefreshCw, TrendingUp } from "lucide-react";

interface MinutoBucket {
  hora: string;
  corridas: number;
}

const gerarDados = (): MinutoBucket[] => {
  const agora = new Date();
  return Array.from({ length: 30 }, (_, i) => {
    const t = new Date(agora.getTime() - (29 - i) * 60000);
    const h = t.getHours().toString().padStart(2, "0");
    const m = t.getMinutes().toString().padStart(2, "0");
    return { hora: `${h}:${m}`, corridas: Math.floor(Math.random() * 12) + 1 };
  });
};

const CorridasPorMinuto: React.FC = () => {
  const [dados, setDados]   = useState<MinutoBucket[]>(gerarDados);
  const [tick, setTick]     = useState(0);

  useEffect(() => {
    const t = setInterval(() => {
      setDados(prev => {
        const agora = new Date();
        const h = agora.getHours().toString().padStart(2, "0");
        const m = agora.getMinutes().toString().padStart(2, "0");
        return [...prev.slice(1), { hora: `${h}:${m}`, corridas: Math.floor(Math.random() * 12) + 1 }];
      });
      setTick(t => t + 1);
    }, 10000);
    return () => clearInterval(t);
  }, []);

  const atual  = dados[dados.length - 1].corridas;
  const media  = Math.round(dados.reduce((s, d) => s + d.corridas, 0) / dados.length);
  const maxVal = Math.max(...dados.map(d => d.corridas));
  const total  = dados.reduce((s, d) => s + d.corridas, 0);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Corridas por Minuto</h2>
          <p className="text-neutral-400 text-sm mt-1">Métricas de throughput em tempo real — últimos 30 minutos.</p>
        </div>
        <span className="flex items-center gap-1.5 text-xs text-green-400"><span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" /> Ao vivo</span>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Activity size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Agora</p></div>
          <p className="text-2xl font-bold text-blue-400">{atual}<span className="text-xs text-neutral-500 ml-1">/min</span></p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Média 30min</p></div>
          <p className="text-2xl font-bold text-green-400">{media}<span className="text-xs text-neutral-500 ml-1">/min</span></p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Pico no Período</p>
          <p className="text-2xl font-bold text-amber-400">{maxVal}<span className="text-xs text-neutral-500 ml-1">/min</span></p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Total 30min</p>
          <p className="text-2xl font-bold">{total}</p>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-neutral-300">Linha do Tempo (30 min)</h3>
          <span className="text-xs text-neutral-600">Atualiza a cada 10s · tick #{tick}</span>
        </div>
        <div className="flex items-end gap-0.5 h-32">
          {dados.map((d, i) => {
            const pct = maxVal > 0 ? (d.corridas / maxVal) * 100 : 0;
            const isLast = i === dados.length - 1;
            return (
              <div key={i} className="flex-1 flex flex-col items-center gap-0.5 group relative">
                <div className="flex-1 flex items-end w-full">
                  <div className={`w-full rounded-t transition-all ${isLast ? "bg-blue-500" : "bg-blue-900/60"}`} style={{ height: `${Math.max(pct, 4)}%` }} />
                </div>
                <span className="text-neutral-700 text-[8px] rotate-90 translate-y-2">{i % 5 === 0 ? d.hora : ""}</span>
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
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Corridas/min</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Barra</th>
            </tr>
          </thead>
          <tbody>
            {[...dados].reverse().slice(0, 10).map((d, i) => (
              <tr key={i} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-2 text-xs text-neutral-400">{d.hora}</td>
                <td className="px-4 py-2 text-right font-bold">{d.corridas}</td>
                <td className="px-4 py-2">
                  <div className="h-2 bg-neutral-800 rounded-full w-32 overflow-hidden">
                    <div className="h-full bg-blue-600 rounded-full" style={{ width: `${(d.corridas / maxVal) * 100}%` }} />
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

export default CorridasPorMinuto;
