import { useEffect, useState } from "react";
import { CheckCircle, RefreshCw, Star } from "lucide-react";
import { listarCorridas } from "../../../../../services/corridas.service";
import { fmtBRL, fmtDateTime } from "../../../../../lib/utils";

interface Corrida {
  id: string;
  origem?: string;
  destino?: string;
  motoristaNome?: string;
  passageiroNome?: string;
  valor?: number;
  encerradaEm?: string;
  avaliacao?: number;
  distancia?: number;
}

const CorridasEncerradas: React.FC = () => {
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [loading, setLoading]   = useState(true);

  const carregar = () => {
    setLoading(true);
    listarCorridas({ status: "CONCLUIDA", limit: 50 })
      .then(res => { const items = res.data ?? res ?? []; setCorridas(Array.isArray(items) ? items : []); })
      .catch(() => setCorridas([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { carregar(); }, []);

  const totalReceita = corridas.reduce((s, c) => s + (c.valor ?? 0), 0);
  const mediaAval    = corridas.filter(c => c.avaliacao).length > 0
    ? (corridas.reduce((s, c) => s + (c.avaliacao ?? 0), 0) / corridas.filter(c => c.avaliacao).length).toFixed(1)
    : "—";

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Corridas Encerradas</h2>
          <p className="text-neutral-400 text-sm mt-1">Histórico recente das corridas concluídas hoje.</p>
        </div>
        <button onClick={carregar} disabled={loading} className="flex items-center gap-1 px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 disabled:opacity-40 transition-all">
          <RefreshCw size={12} className={loading ? "animate-spin" : ""} /> Atualizar
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Encerradas</p></div>
          <p className="text-2xl font-bold text-green-400">{loading ? "—" : corridas.length}</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Receita Gerada</p>
          <p className="text-2xl font-bold text-blue-400">{loading ? "—" : fmtBRL(totalReceita)}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Star size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Avaliação Média</p></div>
          <p className="text-2xl font-bold text-amber-400">{loading ? "—" : `${mediaAval} ★`}</p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-neutral-500 text-sm py-8 justify-center"><RefreshCw size={14} className="animate-spin" /> Carregando...</div>
      ) : corridas.length === 0 ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-10 text-center">
          <CheckCircle size={32} className="mx-auto text-neutral-700 mb-3" />
          <p className="text-neutral-500 text-sm">Nenhuma corrida encerrada registrada.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-800 bg-neutral-900/50">
                <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">ID</th>
                <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Trajeto</th>
                <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Motorista</th>
                <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Valor</th>
                <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Avaliação</th>
                <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Encerrado em</th>
              </tr>
            </thead>
            <tbody>
              {corridas.map(c => (
                <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-neutral-400">{c.id.slice(0, 8)}</td>
                  <td className="px-4 py-3 text-xs text-neutral-300 max-w-40 truncate">{c.origem ?? "—"} → {c.destino ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-neutral-400">{c.motoristaNome ?? "—"}</td>
                  <td className="px-4 py-3 text-right text-green-400 font-semibold">{fmtBRL(c.valor ?? 0)}</td>
                  <td className="px-4 py-3 text-right text-amber-400">{c.avaliacao ? `${c.avaliacao} ★` : "—"}</td>
                  <td className="px-4 py-3 text-xs text-neutral-500">{c.encerradaEm ? fmtDateTime(c.encerradaEm) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default CorridasEncerradas;
