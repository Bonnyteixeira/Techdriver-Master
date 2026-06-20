import { useState, useEffect } from "react";
import { DollarSign, TrendingUp, Car, RefreshCw } from "lucide-react";
import { estatisticasCorridas, type CorridasStats } from "../../../../services/corridas.service";
import { fmtBRL, fmtNum } from "../../../../lib/utils";

const meses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const mockMensal = [42000, 38500, 51000, 47200, 55800, 61300, 0, 0, 0, 0, 0, 0];

const FaturamentoGeral: React.FC = () => {
  const [stats, setStats] = useState<CorridasStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    estatisticasCorridas().then(setStats).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const maxVal = Math.max(...mockMensal.filter(v => v > 0));

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Faturamento Geral</h2>
        <p className="text-neutral-400 text-sm mt-1">Receita acumulada da plataforma por período.</p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-neutral-500"><RefreshCw size={14} className="animate-spin" /> Carregando...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-2"><DollarSign size={18} className="text-blue-400" /><p className="text-xs text-neutral-400">Receita Total</p></div>
            <p className="text-3xl font-bold">{stats ? fmtBRL(stats.receitaTotal) : "—"}</p>
          </div>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-2"><Car size={18} className="text-green-400" /><p className="text-xs text-neutral-400">Corridas Finalizadas</p></div>
            <p className="text-3xl font-bold text-green-400">{stats ? fmtNum(stats.finalizadas) : "—"}</p>
          </div>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-2"><TrendingUp size={18} className="text-amber-400" /><p className="text-xs text-neutral-400">Ticket Médio</p></div>
            <p className="text-3xl font-bold text-amber-400">
              {stats && stats.finalizadas > 0 ? fmtBRL(stats.receitaTotal / stats.finalizadas) : "—"}
            </p>
          </div>
        </div>
      )}

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
        <h3 className="text-sm font-semibold text-neutral-300 mb-4">Faturamento Mensal 2026</h3>
        <div className="flex items-end gap-2 h-40">
          {meses.map((m, i) => {
            const val = mockMensal[i];
            const height = val > 0 ? Math.max(8, (val / maxVal) * 100) : 0;
            return (
              <div key={m} className="flex-1 flex flex-col items-center gap-1">
                <div className="relative w-full flex items-end justify-center" style={{ height: "120px" }}>
                  <div
                    className={`w-full rounded-t ${val > 0 ? "bg-blue-600" : "bg-neutral-800"}`}
                    style={{ height: `${height}%` }}
                    title={val > 0 ? fmtBRL(val) : "Sem dados"}
                  />
                </div>
                <p className="text-xs text-neutral-500">{m}</p>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-neutral-600 mt-2">* Jul–Dez: sem dados ainda</p>
      </div>
    </div>
  );
};

export default FaturamentoGeral;
