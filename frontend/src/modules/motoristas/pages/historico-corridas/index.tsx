import { useState, useEffect, useCallback } from "react";
import { ArrowLeft, Search, RefreshCw, MapPin, Clock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { listarCorridas, type Corrida, type CorridaStatus } from "../../../../services/corridas.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";

const statusStyle: Record<CorridaStatus, string> = {
  CONCLUIDA:     "text-green-400 bg-green-900/20 border-green-800/40",
  CANCELADA:     "text-red-400 bg-red-900/20 border-red-800/40",
  EM_ANDAMENTO:  "text-blue-400 bg-blue-900/20 border-blue-800/40",
  ACEITA:        "text-cyan-400 bg-cyan-900/20 border-cyan-800/40",
  SOLICITADA:    "text-amber-400 bg-amber-900/20 border-amber-800/40",
  NAO_ENCONTRADO:"text-neutral-400 bg-neutral-800 border-neutral-700",
};

const HistoricoCorridas = () => {
  const navigate = useNavigate();
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filtroStatus, setFiltroStatus] = useState<CorridaStatus | "">("");

  const carregar = useCallback(async () => {
    setLoading(true);
    setErro("");
    try {
      const res = await listarCorridas({ page, limit: 20, status: filtroStatus || undefined });
      setCorridas(res.data);
      setTotalPages(res.meta?.totalPages ?? 1);
    } catch {
      setErro("Falha ao carregar corridas.");
    } finally {
      setLoading(false);
    }
  }, [page, filtroStatus]);

  useEffect(() => { carregar(); }, [carregar]);

  const filtradas = corridas.filter(c =>
    !busca || c.id.toLowerCase().includes(busca.toLowerCase()) ||
    c.origem?.toLowerCase().includes(busca.toLowerCase()) ||
    c.destino?.toLowerCase().includes(busca.toLowerCase())
  );

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all">
        <ArrowLeft size={20} /> Voltar
      </button>

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold">Histórico de Corridas</h1>
          <p className="text-neutral-400 text-sm mt-1">Registro de todas as corridas da plataforma.</p>
        </div>
        <button onClick={carregar} disabled={loading} className="flex items-center gap-2 px-4 py-2 text-sm bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 transition disabled:opacity-40">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Atualizar
        </button>
      </div>

      {erro && <div className="mb-4 px-4 py-3 bg-red-950/40 border border-red-800/50 rounded-lg text-red-400 text-sm">{erro}</div>}

      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por ID, origem ou destino..." className="bg-neutral-800 border border-neutral-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-blue-500 w-72" />
        </div>
        <select value={filtroStatus} onChange={e => { setFiltroStatus(e.target.value as CorridaStatus | ""); setPage(1); }} className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
          <option value="">Todos os status</option>
          <option value="CONCLUIDA">Concluída</option>
          <option value="CANCELADA">Cancelada</option>
          <option value="EM_ANDAMENTO">Em Andamento</option>
          <option value="ACEITA">Aceita</option>
          <option value="SOLICITADA">Solicitada</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">Origem → Destino</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">Distância</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">Valor</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">Data</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500"><RefreshCw size={14} className="animate-spin inline mr-2" />Carregando...</td></tr>
            ) : filtradas.map(c => (
              <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-mono text-xs text-neutral-500">{c.id.slice(0, 8)}…</td>
                <td className="px-4 py-3 max-w-[220px]">
                  <div className="flex items-center gap-1 text-xs text-neutral-300 truncate">
                    <MapPin size={11} className="text-green-400 shrink-0" /> {c.origem ?? "—"}
                  </div>
                  <div className="flex items-center gap-1 text-xs text-neutral-500 truncate mt-0.5">
                    <MapPin size={11} className="text-red-400 shrink-0" /> {c.destino ?? "—"}
                  </div>
                </td>
                <td className="px-4 py-3 text-neutral-300">{c.distancia != null ? `${c.distancia.toFixed(1)} km` : "—"}</td>
                <td className="px-4 py-3 text-green-400 font-semibold">{c.valor != null ? fmtBRL(c.valor) : "—"}</td>
                <td className="px-4 py-3 text-xs text-neutral-400">
                  <div className="flex items-center gap-1"><Clock size={11} />{fmtDateTime(c.createdAt)}</div>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${statusStyle[c.status] ?? "text-neutral-400 bg-neutral-800 border-neutral-700"}`}>{c.status}</span>
                </td>
              </tr>
            ))}
            {!loading && filtradas.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Nenhuma corrida encontrada.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-4">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 disabled:opacity-40 transition">Anterior</button>
          <span className="text-xs text-neutral-400">Página {page} de {totalPages}</span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 disabled:opacity-40 transition">Próxima</button>
        </div>
      )}
    </div>
  );
};

export default HistoricoCorridas;
