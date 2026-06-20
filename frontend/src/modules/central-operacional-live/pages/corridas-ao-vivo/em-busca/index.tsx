import { useEffect, useState } from "react";
import { Search, RefreshCw, Clock } from "lucide-react";
import { listarCorridas } from "../../../../../services/corridas.service";
import { fmtBRL, fmtDateTime } from "../../../../../lib/utils";

interface Corrida {
  id: string;
  origem?: string;
  destino?: string;
  passageiroNome?: string;
  valor?: number;
  solicitadaEm?: string;
  tempoBusca?: number;
}

const CorridasEmBusca: React.FC = () => {
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [loading, setLoading]   = useState(true);

  const carregar = () => {
    setLoading(true);
    listarCorridas({ status: "BUSCANDO_MOTORISTA", limit: 50 })
      .then(res => { const items = res.data ?? res ?? []; setCorridas(Array.isArray(items) ? items : []); })
      .catch(() => setCorridas([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    carregar();
    const t = setInterval(carregar, 10000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Corridas em Busca</h2>
          <p className="text-neutral-400 text-sm mt-1">Corridas aguardando pareamento com motorista — atualização a cada 10s.</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 text-xs text-amber-400"><span className="w-2 h-2 bg-amber-400 rounded-full animate-pulse" /> Buscando</span>
          <button onClick={carregar} disabled={loading} className="flex items-center gap-1 px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 disabled:opacity-40 transition-all">
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} /> Atualizar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Search size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Em Busca</p></div>
          <p className="text-2xl font-bold text-amber-400">{loading ? "—" : corridas.length}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-neutral-400" /><p className="text-xs text-neutral-400">Valor Total Estimado</p></div>
          <p className="text-2xl font-bold">{loading ? "—" : fmtBRL(corridas.reduce((s, c) => s + (c.valor ?? 0), 0))}</p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-neutral-500 text-sm py-8 justify-center"><RefreshCw size={14} className="animate-spin" /> Carregando...</div>
      ) : corridas.length === 0 ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-10 text-center">
          <Search size={32} className="mx-auto text-neutral-700 mb-3" />
          <p className="text-neutral-500 text-sm">Nenhuma corrida em busca de motorista.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {corridas.map(c => (
            <div key={c.id} className="bg-neutral-900 border border-amber-900/20 rounded-xl p-4 flex items-center gap-4">
              <div className="w-8 h-8 rounded-full bg-amber-900/30 border border-amber-800/40 flex items-center justify-center flex-shrink-0">
                <Search size={14} className="text-amber-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-neutral-200 truncate">{c.origem ?? "—"} → {c.destino ?? "—"}</p>
                <p className="text-xs text-neutral-500 mt-0.5">Passageiro: {c.passageiroNome ?? "—"} · {c.solicitadaEm ? fmtDateTime(c.solicitadaEm) : "—"}</p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-sm font-semibold text-green-400">{fmtBRL(c.valor ?? 0)}</p>
                {c.tempoBusca != null && (
                  <p className="text-xs text-amber-400">{c.tempoBusca}s buscando</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CorridasEmBusca;
