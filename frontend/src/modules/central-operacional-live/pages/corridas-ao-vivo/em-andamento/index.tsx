import { useEffect, useState } from "react";
import { Car, RefreshCw, MapPin } from "lucide-react";
import { listarCorridas } from "../../../../../services/corridas.service";
import { fmtBRL, fmtDateTime } from "../../../../../lib/utils";

interface Corrida {
  id: string;
  origem?: string;
  destino?: string;
  motoristaNome?: string;
  passageiroNome?: string;
  valor?: number;
  iniciadaEm?: string;
}

const CorridasEmAndamento: React.FC = () => {
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [loading, setLoading]   = useState(true);

  const carregar = () => {
    setLoading(true);
    listarCorridas({ status: "EM_ANDAMENTO", limit: 50 })
      .then(res => { const items = res.data ?? res ?? []; setCorridas(Array.isArray(items) ? items : []); })
      .catch(() => setCorridas([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    carregar();
    const t = setInterval(carregar, 15000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Corridas em Andamento</h2>
          <p className="text-neutral-400 text-sm mt-1">Visualização ao vivo — atualização automática a cada 15s.</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 text-xs text-green-400"><span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" /> Ao vivo</span>
          <button onClick={carregar} disabled={loading} className="flex items-center gap-1 px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 disabled:opacity-40 transition-all">
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} /> Atualizar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Car size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Em Andamento</p></div>
          <p className="text-2xl font-bold text-blue-400">{loading ? "—" : corridas.length}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Valor Total</p>
          <p className="text-2xl font-bold text-green-400">{loading ? "—" : fmtBRL(corridas.reduce((s, c) => s + (c.valor ?? 0), 0))}</p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-neutral-500 text-sm py-8 justify-center"><RefreshCw size={14} className="animate-spin" /> Carregando...</div>
      ) : corridas.length === 0 ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-10 text-center">
          <Car size={32} className="mx-auto text-neutral-700 mb-3" />
          <p className="text-neutral-500 text-sm">Nenhuma corrida em andamento.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {corridas.map(c => (
            <div key={c.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center gap-4 hover:border-neutral-700 transition-all">
              <div className="w-8 h-8 rounded-full bg-blue-900/30 border border-blue-800/40 flex items-center justify-center flex-shrink-0">
                <Car size={14} className="text-blue-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 text-xs mb-1">
                  <MapPin size={10} className="text-green-400 flex-shrink-0" />
                  <span className="truncate text-neutral-300">{c.origem ?? "—"}</span>
                  <span className="text-neutral-600">→</span>
                  <MapPin size={10} className="text-red-400 flex-shrink-0" />
                  <span className="truncate text-neutral-300">{c.destino ?? "—"}</span>
                </div>
                <p className="text-xs text-neutral-500">{c.motoristaNome ?? "—"} → {c.passageiroNome ?? "—"}</p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-sm font-semibold text-green-400">{fmtBRL(c.valor ?? 0)}</p>
                <p className="text-xs text-neutral-600">{c.iniciadaEm ? fmtDateTime(c.iniciadaEm) : "—"}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CorridasEmAndamento;
