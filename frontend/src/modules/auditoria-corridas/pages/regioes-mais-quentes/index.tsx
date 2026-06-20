import { Flame, MapPin, TrendingUp } from "lucide-react";
import { fmtNum } from "../../../../lib/utils";

interface Regiao {
  id: string;
  nome: string;
  cidade: string;
  corridas: number;
  crescimento: number;
  intensidade: "CRITICA" | "ALTA" | "MEDIA" | "BAIXA";
  lat: number;
  lng: number;
}

const regioes: Regiao[] = [
  { id: "r1",  nome: "Savassi",            cidade: "BH",       corridas: 2840, crescimento: 18.2, intensidade: "CRITICA", lat: -19.934, lng: -43.933 },
  { id: "r2",  nome: "Centro",             cidade: "BH",       corridas: 2210, crescimento: 7.5,  intensidade: "CRITICA", lat: -19.919, lng: -43.938 },
  { id: "r3",  nome: "Lourdes",            cidade: "BH",       corridas: 1850, crescimento: 22.1, intensidade: "ALTA",   lat: -19.937, lng: -43.940 },
  { id: "r4",  nome: "Praça da República", cidade: "SP",       corridas: 1620, crescimento: 5.8,  intensidade: "ALTA",   lat: -23.543, lng: -46.641 },
  { id: "r5",  nome: "Paulista",           cidade: "SP",       corridas: 1580, crescimento: 12.3, intensidade: "ALTA",   lat: -23.561, lng: -46.656 },
  { id: "r6",  nome: "Pampulha",           cidade: "BH",       corridas: 980,  crescimento: 3.1,  intensidade: "MEDIA",  lat: -19.869, lng: -43.966 },
  { id: "r7",  nome: "Campinas Centro",    cidade: "Campinas", corridas: 720,  crescimento: 15.6, intensidade: "MEDIA",  lat: -22.905, lng: -47.062 },
  { id: "r8",  nome: "Goiânia Setor Bueno",cidade: "Goiânia",  corridas: 510,  crescimento: -2.8, intensidade: "MEDIA",  lat: -16.694, lng: -49.249 },
  { id: "r9",  nome: "Salvador Centro",    cidade: "Salvador", corridas: 380,  crescimento: 8.4,  intensidade: "BAIXA",  lat: -12.972, lng: -38.501 },
  { id: "r10", nome: "Barreiro",           cidade: "BH",       corridas: 290,  crescimento: -5.1, intensidade: "BAIXA",  lat: -19.986, lng: -44.011 },
];

const intCfg = {
  CRITICA: { cls: "text-red-400 bg-red-900/20 border-red-800/40", label: "Crítica" },
  ALTA:    { cls: "text-orange-400 bg-orange-900/20 border-orange-800/40", label: "Alta" },
  MEDIA:   { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40", label: "Média" },
  BAIXA:   { cls: "text-blue-400 bg-blue-900/20 border-blue-800/40", label: "Baixa" },
};

const maxCorridas = regioes[0].corridas;

const RegioesMaisQuentes: React.FC = () => {
  const totalCorridas = regioes.reduce((s, r) => s + r.corridas, 0);
  const crescMedio    = (regioes.reduce((s, r) => s + r.crescimento, 0) / regioes.length).toFixed(1);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Regiões Mais Quentes</h2>
        <p className="text-neutral-400 text-sm mt-1">Heatmap de demanda por bairro e cidade.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Flame size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Região Mais Quente</p></div>
          <p className="text-xl font-bold text-red-400">{regioes[0].nome}</p>
          <p className="text-xs text-neutral-500">{regioes[0].cidade}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Corridas Totais</p>
          <p className="text-2xl font-bold">{fmtNum(totalCorridas)}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Crescimento Médio</p></div>
          <p className="text-2xl font-bold text-green-400">+{crescMedio}%</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-neutral-300 mb-4">Ranking de Demanda</h3>
          <div className="space-y-3">
            {regioes.map((r, i) => {
              const pct = (r.corridas / maxCorridas) * 100;
              const cfg = intCfg[r.intensidade];
              return (
                <div key={r.id} className="flex items-center gap-2">
                  <span className="text-xs text-neutral-600 w-4 text-right flex-shrink-0">{i + 1}</span>
                  <div className="flex-1">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-neutral-300">{r.nome} <span className="text-neutral-600">({r.cidade})</span></span>
                      <span className="text-neutral-400">{fmtNum(r.corridas)}</span>
                    </div>
                    <div className="h-2 bg-neutral-800 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${r.intensidade === "CRITICA" ? "bg-red-600" : r.intensidade === "ALTA" ? "bg-orange-600" : r.intensidade === "MEDIA" ? "bg-amber-600" : "bg-blue-600"}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-semibold border flex-shrink-0 ${cfg.cls}`}>{cfg.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-neutral-300 mb-3">Crescimento por Região</h3>
            <div className="space-y-2">
              {[...regioes].sort((a, b) => b.crescimento - a.crescimento).slice(0, 7).map(r => (
                <div key={r.id} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-neutral-300"><MapPin size={10} className="text-neutral-600" />{r.nome}</span>
                  <span className={`font-semibold ${r.crescimento >= 0 ? "text-green-400" : "text-red-400"}`}>{r.crescimento >= 0 ? "+" : ""}{r.crescimento}%</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-neutral-300 mb-3">Intensidade por Nível</h3>
            {(["CRITICA", "ALTA", "MEDIA", "BAIXA"] as const).map(nivel => {
              const count = regioes.filter(r => r.intensidade === nivel).length;
              const cfg = intCfg[nivel];
              return (
                <div key={nivel} className="flex items-center justify-between py-1.5 border-b border-neutral-800/40 last:border-0">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold border ${cfg.cls}`}>
                    <Flame size={10} /> {cfg.label}
                  </span>
                  <span className="text-sm font-bold">{count} regiões</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegioesMaisQuentes;
