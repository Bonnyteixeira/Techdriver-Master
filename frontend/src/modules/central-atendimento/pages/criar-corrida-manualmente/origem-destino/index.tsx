import { useState } from "react";
import { MapPin, Navigation } from "lucide-react";

const sugestoesOrigem = ["Av. Afonso Pena, 1000", "Rua da Bahia, 500", "Praça Sete, 100", "Shopping Pátio Savassi"];
const sugestoesDestino = ["Aeroporto de Confins", "Hospital Felício Rocho", "UFMG Campus Pampulha", "Rodoviária de BH"];

const OrigemDestino: React.FC = () => {
  const [origem, setOrigem]   = useState("");
  const [destino, setDestino] = useState("");
  const [showOrigem, setShowOrigem]   = useState(false);
  const [showDestino, setShowDestino] = useState(false);

  const distanciaEst  = origem && destino ? "8,4 km" : "—";
  const tempoEst      = origem && destino ? "18 min" : "—";
  const valorEst      = origem && destino ? "R$ 24,50" : "—";

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Origem e Destino</h2>
        <p className="text-neutral-400 text-sm mt-1">Etapa 2 de 6 — Informe os endereços de partida e chegada.</p>
      </div>

      <div className="space-y-4">
        <div className="relative">
          <label className="text-xs text-neutral-400 mb-1 block">Ponto de Origem</label>
          <div className="relative">
            <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-green-400" />
            <input
              value={origem}
              onChange={e => { setOrigem(e.target.value); setShowOrigem(true); }}
              onFocus={() => setShowOrigem(true)}
              onBlur={() => setTimeout(() => setShowOrigem(false), 200)}
              placeholder="Endereço de origem..."
              className="w-full pl-9 pr-4 py-2.5 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg focus:outline-none focus:border-green-500"
            />
          </div>
          {showOrigem && (
            <div className="absolute z-10 w-full mt-1 bg-neutral-800 border border-neutral-700 rounded-lg overflow-hidden">
              {sugestoesOrigem.filter(s => !origem || s.toLowerCase().includes(origem.toLowerCase())).map(s => (
                <button key={s} onClick={() => { setOrigem(s); setShowOrigem(false); }} className="w-full text-left px-4 py-2.5 text-sm text-neutral-300 hover:bg-neutral-700 flex items-center gap-2">
                  <MapPin size={11} className="text-green-400" />{s}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative">
          <label className="text-xs text-neutral-400 mb-1 block">Ponto de Destino</label>
          <div className="relative">
            <Navigation size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-red-400" />
            <input
              value={destino}
              onChange={e => { setDestino(e.target.value); setShowDestino(true); }}
              onFocus={() => setShowDestino(true)}
              onBlur={() => setTimeout(() => setShowDestino(false), 200)}
              placeholder="Endereço de destino..."
              className="w-full pl-9 pr-4 py-2.5 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg focus:outline-none focus:border-red-500"
            />
          </div>
          {showDestino && (
            <div className="absolute z-10 w-full mt-1 bg-neutral-800 border border-neutral-700 rounded-lg overflow-hidden">
              {sugestoesDestino.filter(s => !destino || s.toLowerCase().includes(destino.toLowerCase())).map(s => (
                <button key={s} onClick={() => { setDestino(s); setShowDestino(false); }} className="w-full text-left px-4 py-2.5 text-sm text-neutral-300 hover:bg-neutral-700 flex items-center gap-2">
                  <Navigation size={11} className="text-red-400" />{s}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {(origem || destino) && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-3">Estimativas de Rota</p>
          <div className="grid grid-cols-3 gap-4">
            <div><p className="text-xs text-neutral-500">Distância</p><p className="text-lg font-bold">{distanciaEst}</p></div>
            <div><p className="text-xs text-neutral-500">Tempo</p><p className="text-lg font-bold">{tempoEst}</p></div>
            <div><p className="text-xs text-neutral-500">Valor Est.</p><p className="text-lg font-bold text-green-400">{valorEst}</p></div>
          </div>
        </div>
      )}

      <button disabled={!origem || !destino} className="px-4 py-2.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
        Confirmar Rota →
      </button>
    </div>
  );
};

export default OrigemDestino;
