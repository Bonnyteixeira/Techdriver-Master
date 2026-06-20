import { useEffect, useState } from "react";
import { XCircle, RefreshCw } from "lucide-react";
import { listarCorridas } from "../../../../services/corridas.service";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";

type MotivoCancelamento = "PASSAGEIRO" | "MOTORISTA" | "SISTEMA" | "TIMEOUT" | "OUTRO";

interface CancelamentoItem {
  id: string;
  origem: string;
  destino: string;
  motoristaNome?: string;
  passageiroNome?: string;
  valor: number;
  canceladaEm: string;
  motivoCancelamento?: MotivoCancelamento | string;
}

const motivoLabel: Record<string, string> = {
  PASSAGEIRO: "Cancelado pelo passageiro",
  MOTORISTA:  "Cancelado pelo motorista",
  SISTEMA:    "Cancelado pelo sistema",
  TIMEOUT:    "Timeout — sem aceite",
  OUTRO:      "Outro motivo",
};

const Cancelamentos: React.FC = () => {
  const [corridas, setCorridas] = useState<CancelamentoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtroMotivo, setFiltroMotivo] = useState("");

  const carregar = () => {
    setLoading(true);
    listarCorridas({ status: "CANCELADA", limit: 50 })
      .then(res => {
        const items = res.data ?? res ?? [];
        setCorridas(Array.isArray(items) ? items : []);
      })
      .catch(() => setCorridas([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { carregar(); }, []);

  const filtradas = filtroMotivo
    ? corridas.filter(c => (c.motivoCancelamento ?? "OUTRO") === filtroMotivo)
    : corridas;

  const totalPerdido = corridas.reduce((s, c) => s + (c.valor ?? 0), 0);
  const porMotivo = Object.entries(motivoLabel).map(([k]) => ({
    motivo: k,
    count: corridas.filter(c => (c.motivoCancelamento ?? "OUTRO") === k).length,
  })).filter(m => m.count > 0);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Cancelamentos</h2>
          <p className="text-neutral-400 text-sm mt-1">Corridas canceladas e motivos registrados.</p>
        </div>
        <button onClick={carregar} disabled={loading} className="flex items-center gap-1 px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 disabled:opacity-40 transition-all">
          <RefreshCw size={12} className={loading ? "animate-spin" : ""} /> Atualizar
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><XCircle size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Cancelamentos</p></div>
          <p className="text-2xl font-bold text-red-400">{loading ? "—" : corridas.length}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Receita Perdida</p>
          <p className="text-2xl font-bold text-neutral-400">{loading ? "—" : fmtBRL(totalPerdido)}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Motivos Únicos</p>
          <p className="text-2xl font-bold">{porMotivo.length}</p>
        </div>
      </div>

      {porMotivo.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => setFiltroMotivo("")} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtroMotivo === "" ? "bg-blue-600 border-blue-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
            Todos ({corridas.length})
          </button>
          {porMotivo.map(m => (
            <button key={m.motivo} onClick={() => setFiltroMotivo(m.motivo)} className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${filtroMotivo === m.motivo ? "bg-red-600 border-red-600 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700"}`}>
              {motivoLabel[m.motivo] ?? m.motivo} ({m.count})
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-neutral-500 text-sm py-8 justify-center">
          <RefreshCw size={14} className="animate-spin" /> Carregando...
        </div>
      ) : filtradas.length === 0 ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-10 text-center">
          <XCircle size={32} className="mx-auto text-neutral-700 mb-3" />
          <p className="text-neutral-500 text-sm">Nenhum cancelamento encontrado.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-800 bg-neutral-900/50">
                <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">ID</th>
                <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Trajeto</th>
                <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Motivo</th>
                <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Motorista</th>
                <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Valor</th>
                <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Cancelado em</th>
              </tr>
            </thead>
            <tbody>
              {filtradas.map(c => (
                <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-neutral-400">{c.id.slice(0, 8)}</td>
                  <td className="px-4 py-3 text-xs text-neutral-300 max-w-48 truncate">{c.origem ?? "—"} → {c.destino ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-red-400">{motivoLabel[c.motivoCancelamento ?? ""] ?? c.motivoCancelamento ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-neutral-400">{c.motoristaNome ?? "—"}</td>
                  <td className="px-4 py-3 text-right text-neutral-500">{fmtBRL(c.valor ?? 0)}</td>
                  <td className="px-4 py-3 text-xs text-neutral-400">{c.canceladaEm ? fmtDateTime(c.canceladaEm) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default Cancelamentos;
