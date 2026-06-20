import { useState, useEffect, useCallback } from "react";
import { ArrowLeft, RefreshCw, Search, CheckCircle, XCircle, Clock, AlertTriangle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { listarCorridas, cancelarCorrida, type Corrida } from "../../../../services/corridas.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";

type ReembolsoStatus = "PENDENTE" | "APROVADO" | "REJEITADO";

interface CorridaComReembolso extends Corrida {
  reembolsoStatus?: ReembolsoStatus;
  motivoCancelamento?: string;
}

const statusReembolso: Record<ReembolsoStatus, { label: string; cls: string; Icon: React.ElementType }> = {
  PENDENTE:  { label: "Pendente",  cls: "text-amber-400 bg-amber-900/20 border-amber-800/40", Icon: Clock },
  APROVADO:  { label: "Aprovado",  cls: "text-green-400 bg-green-900/20 border-green-800/40", Icon: CheckCircle },
  REJEITADO: { label: "Rejeitado", cls: "text-red-400 bg-red-900/20 border-red-800/40",       Icon: XCircle },
};

const ReembolsosCancelamentos: React.FC = () => {
  const navigate = useNavigate();
  const [corridas, setCorridas] = useState<CorridaComReembolso[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [filtroReembolso, setFiltroReembolso] = useState<ReembolsoStatus | "">("");
  const [processando, setProcessando] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await listarCorridas({ status: "CANCELADA", limit: 50 });
      setCorridas(data.map(c => ({ ...c, reembolsoStatus: "PENDENTE" as ReembolsoStatus })));
    } catch {
      setErro("Falha ao carregar cancelamentos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const aprovarReembolso = async (id: string) => {
    setProcessando(id);
    try {
      setCorridas(prev => prev.map(c => c.id === id ? { ...c, reembolsoStatus: "APROVADO" } : c));
    } finally {
      setProcessando(null);
    }
  };

  const rejeitarReembolso = async (id: string) => {
    setProcessando(id);
    try {
      setCorridas(prev => prev.map(c => c.id === id ? { ...c, reembolsoStatus: "REJEITADO" } : c));
    } finally {
      setProcessando(null);
    }
  };

  const pendentes = corridas.filter(c => c.reembolsoStatus === "PENDENTE").length;
  const aprovados = corridas.filter(c => c.reembolsoStatus === "APROVADO").length;
  const valorAprovado = corridas.filter(c => c.reembolsoStatus === "APROVADO").reduce((s, c) => s + (c.valor ?? 0), 0);

  const filtrados = corridas.filter(c => {
    if (filtroReembolso && c.reembolsoStatus !== filtroReembolso) return false;
    if (busca && !c.id.toLowerCase().includes(busca.toLowerCase()) && !c.origem?.toLowerCase().includes(busca.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="p-8 text-white space-y-6">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 w-fit px-4 py-2 rounded-xl bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 hover:text-white transition-all">
        <ArrowLeft size={18} /> Voltar
      </button>

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">Reembolsos & Cancelamentos</h2>
          <p className="text-neutral-400 text-sm mt-1">Gerencie pedidos de reembolso de corridas canceladas.</p>
        </div>
        <button onClick={carregar} disabled={loading} className="flex items-center gap-2 px-4 py-2 text-sm bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 transition disabled:opacity-40">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Atualizar
        </button>
      </div>

      {erro && <div className="px-4 py-3 bg-red-950/40 border border-red-800/50 rounded-lg text-red-400 text-sm">{erro}</div>}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Pendentes de Análise</p>
          <div className="flex items-center gap-2"><Clock size={18} className="text-amber-400" /><span className="text-2xl font-bold text-amber-400">{pendentes}</span></div>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Reembolsos Aprovados</p>
          <div className="flex items-center gap-2"><CheckCircle size={18} className="text-green-400" /><span className="text-2xl font-bold text-green-400">{aprovados}</span></div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Valor Total Reembolsado</p>
          <p className="text-2xl font-bold text-white">{fmtBRL(valorAprovado)}</p>
        </div>
      </div>

      <div className="flex gap-3">
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por ID ou origem..." className="bg-neutral-800 border border-neutral-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-blue-500 w-64" />
        </div>
        <select value={filtroReembolso} onChange={e => setFiltroReembolso(e.target.value as ReembolsoStatus | "")} className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
          <option value="">Todos</option>
          <option value="PENDENTE">Pendente</option>
          <option value="APROVADO">Aprovado</option>
          <option value="REJEITADO">Rejeitado</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">ID Corrida</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Trajeto</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Valor</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Data</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Reembolso</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500"><RefreshCw size={14} className="animate-spin inline mr-2" />Carregando...</td></tr>
            ) : filtrados.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Nenhum cancelamento encontrado.</td></tr>
            ) : filtrados.map(c => {
              const cfg = statusReembolso[c.reembolsoStatus ?? "PENDENTE"];
              const Icon = cfg.Icon;
              return (
                <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-neutral-500">{c.id.slice(0, 8)}…</td>
                  <td className="px-4 py-3 text-xs">
                    <p className="text-neutral-300 truncate max-w-[160px]">{c.origem ?? "—"}</p>
                    <p className="text-neutral-500 truncate max-w-[160px]">{c.destino ?? "—"}</p>
                  </td>
                  <td className="px-4 py-3 text-amber-400 font-semibold">{c.valor != null ? fmtBRL(c.valor) : "—"}</td>
                  <td className="px-4 py-3 text-xs text-neutral-400">{fmtDateTime(c.createdAt)}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
                      <Icon size={11} /> {cfg.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {c.reembolsoStatus === "PENDENTE" && (
                      <div className="flex gap-1.5">
                        <button onClick={() => aprovarReembolso(c.id)} disabled={processando === c.id} className="px-2 py-1 text-xs bg-green-900/30 text-green-400 border border-green-800/40 rounded-lg hover:bg-green-900/50 transition-all disabled:opacity-40">Aprovar</button>
                        <button onClick={() => rejeitarReembolso(c.id)} disabled={processando === c.id} className="px-2 py-1 text-xs bg-red-900/20 text-red-400 border border-red-800/30 rounded-lg hover:bg-red-900/40 transition-all disabled:opacity-40">Rejeitar</button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ReembolsosCancelamentos;
