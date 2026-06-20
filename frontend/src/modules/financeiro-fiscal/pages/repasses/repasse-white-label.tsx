import { useState } from "react";
import { CheckCircle, Clock, Globe, TrendingUp } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";

interface RepasseWL {
  id: string;
  cliente: string;
  plano: string;
  ciclo: "MENSAL" | "TRIMESTRAL";
  valorContrato: number;
  valorRepasse: number;
  vencimento: string;
  status: "PENDENTE" | "PAGO" | "ATRASADO";
}

const mockRepasses: RepasseWL[] = [
  { id: "wl1", cliente: "MotoFácil App",     plano: "White Label Pro",    ciclo: "MENSAL",      valorContrato: 4200, valorRepasse: 3780, vencimento: "2026-06-15", status: "PENDENTE" },
  { id: "wl2", cliente: "RideGo Startup",    plano: "White Label Starter",ciclo: "MENSAL",      valorContrato: 1800, valorRepasse: 1620, vencimento: "2026-06-10", status: "PAGO" },
  { id: "wl3", cliente: "TaxiNow Corp",      plano: "White Label Pro",    ciclo: "TRIMESTRAL",  valorContrato: 9800, valorRepasse: 8820, vencimento: "2026-06-01", status: "ATRASADO" },
  { id: "wl4", cliente: "EntregaRápida ME",  plano: "White Label Basic",  ciclo: "MENSAL",      valorContrato: 980,  valorRepasse: 882,  vencimento: "2026-06-20", status: "PENDENTE" },
  { id: "wl5", cliente: "CabApp Brasil",     plano: "White Label Pro",    ciclo: "MENSAL",      valorContrato: 3500, valorRepasse: 3150, vencimento: "2026-06-25", status: "PENDENTE" },
];

const statusCfg = {
  PENDENTE: { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40", label: "Pendente" },
  PAGO:     { cls: "text-green-400 bg-green-900/20 border-green-800/40", label: "Pago" },
  ATRASADO: { cls: "text-red-400 bg-red-900/20 border-red-800/40",       label: "Atrasado" },
};

const RepasseWhiteLabel: React.FC = () => {
  const [repasses, setRepasses] = useState<RepasseWL[]>(mockRepasses);
  const [processando, setProcessando] = useState<string | null>(null);

  const processar = (id: string) => {
    setProcessando(id);
    setTimeout(() => {
      setRepasses(prev => prev.map(r => r.id === id ? { ...r, status: "PAGO" } : r));
      setProcessando(null);
    }, 800);
  };

  const totalPendente  = repasses.filter(r => r.status !== "PAGO").reduce((s, r) => s + r.valorRepasse, 0);
  const totalPago      = repasses.filter(r => r.status === "PAGO").reduce((s, r) => s + r.valorRepasse, 0);
  const atrasados      = repasses.filter(r => r.status === "ATRASADO").length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Repasse White Label</h2>
        <p className="text-neutral-400 text-sm mt-1">Gestão dos repasses de clientes que utilizam a solução White Label.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">A Receber</p></div>
          <p className="text-2xl font-bold text-amber-400">{fmtBRL(totalPendente)}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Recebido</p></div>
          <p className="text-2xl font-bold text-green-400">{fmtBRL(totalPago)}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Atrasados</p></div>
          <p className="text-2xl font-bold text-red-400">{atrasados}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Cliente</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Plano</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ciclo</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Contrato</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Repasse (90%)</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Vencimento</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ação</th>
            </tr>
          </thead>
          <tbody>
            {repasses.map(r => {
              const cfg = statusCfg[r.status];
              return (
                <tr key={r.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-medium flex items-center gap-2"><Globe size={13} className="text-blue-400 flex-shrink-0" />{r.cliente}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{r.plano}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{r.ciclo}</td>
                  <td className="px-4 py-3 text-right">{fmtBRL(r.valorContrato)}</td>
                  <td className="px-4 py-3 text-right text-green-400 font-semibold">{fmtBRL(r.valorRepasse)}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{new Date(r.vencimento).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>{cfg.label}</span>
                  </td>
                  <td className="px-4 py-3">
                    {r.status !== "PAGO" && (
                      <button onClick={() => processar(r.id)} disabled={processando === r.id} className="px-2 py-1 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-500 disabled:opacity-40 transition-all">
                        {processando === r.id ? "..." : "Registrar Pagto"}
                      </button>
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

export default RepasseWhiteLabel;
