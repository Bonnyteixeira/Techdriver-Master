import { MapPin, TrendingUp, TrendingDown } from "lucide-react";

interface Regiao {
  id: string;
  nome: string;
  cidade: string;
  corridasHora: number;
  motoristasDisponiveis: number;
  demandaIndex: number;
  tendencia: "UP" | "DOWN" | "STABLE";
}

const regioes: Regiao[] = [
  { id: "r1", nome: "Centro",         cidade: "BH",        corridasHora: 142, motoristasDisponiveis: 38, demandaIndex: 3.7, tendencia: "UP" },
  { id: "r2", nome: "Savassi",        cidade: "BH",        corridasHora: 98,  motoristasDisponiveis: 31, demandaIndex: 3.2, tendencia: "UP" },
  { id: "r3", nome: "Paulista",       cidade: "SP",        corridasHora: 210, motoristasDisponiveis: 72, demandaIndex: 2.9, tendencia: "STABLE" },
  { id: "r4", nome: "Pinheiros",      cidade: "SP",        corridasHora: 165, motoristasDisponiveis: 58, demandaIndex: 2.8, tendencia: "DOWN" },
  { id: "r5", nome: "Barra Funda",    cidade: "SP",        corridasHora: 87,  motoristasDisponiveis: 19, demandaIndex: 4.6, tendencia: "UP" },
  { id: "r6", nome: "Boa Viagem",     cidade: "Recife",    corridasHora: 73,  motoristasDisponiveis: 27, demandaIndex: 2.7, tendencia: "STABLE" },
  { id: "r7", nome: "Petrópolis",     cidade: "Natal",     corridasHora: 54,  motoristasDisponiveis: 21, demandaIndex: 2.6, tendencia: "DOWN" },
  { id: "r8", nome: "Aldeota",        cidade: "Fortaleza", corridasHora: 89,  motoristasDisponiveis: 33, demandaIndex: 2.7, tendencia: "UP" },
];

const indexCor = (idx: number) =>
  idx >= 4 ? "text-red-400" : idx >= 3 ? "text-amber-400" : "text-green-400";

const DemandaPorRegiao: React.FC = () => {
  const totalCorridas     = regioes.reduce((s, r) => s + r.corridasHora, 0);
  const totalMotoristas   = regioes.reduce((s, r) => s + r.motoristasDisponiveis, 0);
  const maiorDemanda      = regioes.reduce((a, b) => a.demandaIndex > b.demandaIndex ? a : b);
  const criticas          = regioes.filter(r => r.demandaIndex >= 4).length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Demanda por Região</h2>
        <p className="text-neutral-400 text-sm mt-1">Distribuição de demanda e oferta de motoristas por zona operacional — agora.</p>
      </div>

      {criticas > 0 && (
        <div className="bg-red-900/20 border border-red-800/50 rounded-xl px-4 py-3 text-red-400 text-sm">
          {criticas} região{criticas > 1 ? "ões" : ""} com índice de demanda crítico (≥ 4.0) — considere redistribuição de motoristas.
        </div>
      )}

      <div className="grid grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Corridas/hora</p>
          <p className="text-2xl font-bold text-blue-400">{totalCorridas}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Motoristas Disp.</p>
          <p className="text-2xl font-bold text-green-400">{totalMotoristas}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Maior Demanda</p>
          <p className="text-lg font-bold text-red-400">{maiorDemanda.nome}</p>
          <p className="text-xs text-neutral-600">{maiorDemanda.cidade} · idx {maiorDemanda.demandaIndex}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Zonas Críticas</p>
          <p className="text-2xl font-bold text-amber-400">{criticas}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Região</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Corridas/h</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Motoristas</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Índice</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tendência</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Intensidade</th>
            </tr>
          </thead>
          <tbody>
            {regioes.sort((a, b) => b.demandaIndex - a.demandaIndex).map(r => (
              <tr key={r.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <MapPin size={11} className="text-neutral-500" />
                    <span className="font-medium">{r.nome}</span>
                    <span className="text-xs text-neutral-600">{r.cidade}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-bold">{r.corridasHora}</td>
                <td className="px-4 py-3 text-right text-green-400">{r.motoristasDisponiveis}</td>
                <td className={`px-4 py-3 text-right font-bold text-lg ${indexCor(r.demandaIndex)}`}>{r.demandaIndex.toFixed(1)}</td>
                <td className="px-4 py-3">
                  {r.tendencia === "UP"     && <TrendingUp size={14} className="text-green-400" />}
                  {r.tendencia === "DOWN"   && <TrendingDown size={14} className="text-red-400" />}
                  {r.tendencia === "STABLE" && <span className="text-xs text-neutral-500">Estável</span>}
                </td>
                <td className="px-4 py-3">
                  <div className="h-2 bg-neutral-800 rounded-full w-24 overflow-hidden">
                    <div className={`h-full rounded-full ${r.demandaIndex >= 4 ? "bg-red-500" : r.demandaIndex >= 3 ? "bg-amber-500" : "bg-green-500"}`} style={{ width: `${(r.demandaIndex / 5) * 100}%` }} />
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

export default DemandaPorRegiao;
