import { useState } from "react";
import { MapPin, Navigation, Car, Search } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";

interface CorridaViva {
  id: string;
  passageiro: string;
  motorista: string;
  origem: string;
  destino: string;
  distanciaTotal: number;
  distanciaPercorrida: number;
  valor: number;
  tempoEstimado: number;
  lat: number;
  lng: number;
}

const mockCorridas: CorridaViva[] = [
  { id: "r1", passageiro: "Ana Lima",      motorista: "Carlos Mendes",   origem: "Savassi, BH",          destino: "Aeroporto Confins",     distanciaTotal: 38.4, distanciaPercorrida: 12.1, valor: 67.50,  tempoEstimado: 34, lat: -19.917, lng: -43.934 },
  { id: "r2", passageiro: "Bruno Costa",   motorista: "Fernanda Souza",  origem: "Shopping Pátio Savassi",destino: "UFMG Campus",           distanciaTotal: 7.2,  distanciaPercorrida: 4.8,  valor: 18.00,  tempoEstimado: 8,  lat: -19.921, lng: -43.940 },
  { id: "r3", passageiro: "Carla Ferreira",motorista: "Diego Alves",     origem: "Centro de BH",         destino: "Shopping Del Rey",      distanciaTotal: 11.5, distanciaPercorrida: 2.3,  valor: 24.50,  tempoEstimado: 22, lat: -19.912, lng: -43.925 },
  { id: "r4", passageiro: "Eduardo Nunes", motorista: "Patricia Lima",   origem: "Bairro Floresta",       destino: "Hospital Felício Rocho",distanciaTotal: 5.8,  distanciaPercorrida: 5.8,  valor: 14.00,  tempoEstimado: 2,  lat: -19.933, lng: -43.920 },
];

const TrajetoAoVivo: React.FC = () => {
  const [busca, setBusca] = useState("");
  const [selecionada, setSelecionada] = useState<string | null>(null);

  const filtradas = busca
    ? mockCorridas.filter(c => c.passageiro.toLowerCase().includes(busca.toLowerCase()) || c.motorista.toLowerCase().includes(busca.toLowerCase()))
    : mockCorridas;

  const corridaSel = mockCorridas.find(c => c.id === selecionada);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Trajeto ao Vivo</h2>
        <p className="text-neutral-400 text-sm mt-1">Acompanhe o trajeto dos motoristas em tempo real.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Car size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Em Trânsito</p></div>
          <p className="text-2xl font-bold text-blue-400">{mockCorridas.length}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Valor Total</p>
          <p className="text-2xl font-bold text-green-400">{fmtBRL(mockCorridas.reduce((s, c) => s + c.valor, 0))}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Distância Total</p>
          <p className="text-2xl font-bold text-amber-400">{mockCorridas.reduce((s, c) => s + c.distanciaTotal, 0).toFixed(1)} km</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Tempo Médio Est.</p>
          <p className="text-2xl font-bold">{Math.round(mockCorridas.reduce((s, c) => s + c.tempoEstimado, 0) / mockCorridas.length)} min</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar motorista ou passageiro..." className="w-full pl-8 pr-3 py-1.5 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg placeholder-neutral-500 focus:outline-none focus:border-blue-500" />
          </div>
          {filtradas.map(c => {
            const pct = Math.round((c.distanciaPercorrida / c.distanciaTotal) * 100);
            const isSelected = selecionada === c.id;
            return (
              <button
                key={c.id}
                onClick={() => setSelecionada(isSelected ? null : c.id)}
                className={`w-full text-left bg-neutral-900 border rounded-xl p-4 transition-all ${isSelected ? "border-blue-600" : "border-neutral-800 hover:border-neutral-700"}`}
              >
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <p className="font-semibold text-sm">{c.motorista}</p>
                    <p className="text-xs text-neutral-500">{c.passageiro}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold text-green-400">{fmtBRL(c.valor)}</p>
                    <p className="text-xs text-neutral-500">{c.tempoEstimado} min rest.</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-xs text-neutral-400 mb-2">
                  <MapPin size={10} className="text-green-400" /> <span className="truncate">{c.origem}</span>
                  <span className="mx-1 text-neutral-600">→</span>
                  <MapPin size={10} className="text-red-400" /> <span className="truncate">{c.destino}</span>
                </div>
                <div>
                  <div className="flex justify-between text-xs text-neutral-500 mb-1">
                    <span>{c.distanciaPercorrida.toFixed(1)} km</span>
                    <span>{c.distanciaTotal.toFixed(1)} km ({pct}%)</span>
                  </div>
                  <div className="h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
          {corridaSel ? (
            <div className="h-full flex flex-col">
              <div className="p-4 border-b border-neutral-800">
                <div className="flex items-center gap-2">
                  <Navigation size={14} className="text-blue-400" />
                  <p className="text-sm font-semibold">{corridaSel.motorista}</p>
                </div>
                <p className="text-xs text-neutral-500 mt-0.5">Coordenadas: {corridaSel.lat.toFixed(4)}, {corridaSel.lng.toFixed(4)}</p>
              </div>
              <div className="flex-1 flex items-center justify-center bg-neutral-950 min-h-64 relative">
                <div className="text-center">
                  <div className="w-16 h-16 rounded-full bg-blue-600/20 border-2 border-blue-500 flex items-center justify-center mx-auto mb-3 animate-pulse">
                    <Car size={24} className="text-blue-400" />
                  </div>
                  <p className="text-xs text-neutral-500">Localização em tempo real</p>
                  <p className="text-xs text-neutral-600 mt-1">Integração com Google Maps disponível</p>
                </div>
                <div className="absolute inset-0 bg-gradient-to-b from-transparent to-neutral-950/20 pointer-events-none" />
              </div>
              <div className="p-4 border-t border-neutral-800 space-y-1 text-xs">
                <div className="flex justify-between"><span className="text-neutral-500">Origem:</span><span className="text-neutral-300">{corridaSel.origem}</span></div>
                <div className="flex justify-between"><span className="text-neutral-500">Destino:</span><span className="text-neutral-300">{corridaSel.destino}</span></div>
                <div className="flex justify-between"><span className="text-neutral-500">Progresso:</span><span className="text-blue-400">{corridaSel.distanciaPercorrida.toFixed(1)} / {corridaSel.distanciaTotal.toFixed(1)} km</span></div>
              </div>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-neutral-600">
              <Navigation size={32} className="mb-3" />
              <p className="text-sm">Selecione uma corrida para ver o trajeto</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TrajetoAoVivo;
