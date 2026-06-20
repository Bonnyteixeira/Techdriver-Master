import { Globe, CheckCircle, Clock, AlertCircle, TrendingUp } from "lucide-react";
import { fmtBRL, fmtDate } from "../../../../../lib/utils";

type StatusWL = "ATIVO" | "TRIAL" | "SUSPENSO" | "CANCELADO";

interface ClienteWL {
  id: string;
  nome: string;
  plano: string;
  corridas: number;
  receita: number;
  inicio: string;
  renovacao: string;
  uptime: number;
  status: StatusWL;
}

const clientes: ClienteWL[] = [
  { id: "wl1", nome: "MotoFácil App",    plano: "Pro",      corridas: 4120, receita: 4200,  inicio: "2025-01-10", renovacao: "2026-07-10", uptime: 99.8, status: "ATIVO" },
  { id: "wl2", nome: "RideGo Startup",   plano: "Starter",  corridas: 980,  receita: 1800,  inicio: "2025-09-01", renovacao: "2026-07-01", uptime: 99.1, status: "ATIVO" },
  { id: "wl3", nome: "TaxiNow Corp",     plano: "Pro",      corridas: 0,    receita: 9800,  inicio: "2024-03-15", renovacao: "2026-06-15", uptime: 0,    status: "SUSPENSO" },
  { id: "wl4", nome: "EntregaRápida ME", plano: "Basic",    corridas: 312,  receita: 980,   inicio: "2026-03-01", renovacao: "2026-07-01", uptime: 98.5, status: "TRIAL" },
  { id: "wl5", nome: "CabApp Brasil",    plano: "Pro",      corridas: 2780, receita: 3500,  inicio: "2025-05-20", renovacao: "2026-07-20", uptime: 99.6, status: "ATIVO" },
  { id: "wl6", nome: "VoomBike",         plano: "Starter",  corridas: 0,    receita: 0,     inicio: "2024-11-01", renovacao: "2025-11-01", uptime: 0,    status: "CANCELADO" },
];

const statusCfg: Record<StatusWL, { cls: string; Icon: React.ElementType; label: string }> = {
  ATIVO:     { cls: "text-green-400 bg-green-900/20 border-green-800/40",   Icon: CheckCircle, label: "Ativo" },
  TRIAL:     { cls: "text-blue-400 bg-blue-900/20 border-blue-800/40",      Icon: Clock,       label: "Trial" },
  SUSPENSO:  { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40",   Icon: AlertCircle, label: "Suspenso" },
  CANCELADO: { cls: "text-neutral-500 bg-neutral-800 border-neutral-700",   Icon: AlertCircle, label: "Cancelado" },
};

const ClientesAtivos: React.FC = () => {
  const ativos    = clientes.filter(c => c.status === "ATIVO").length;
  const mrr       = clientes.filter(c => c.status === "ATIVO").reduce((s, c) => s + c.receita, 0);
  const mediaUp   = clientes.filter(c => c.uptime > 0).reduce((s, c) => s + c.uptime, 0) / clientes.filter(c => c.uptime > 0).length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Clientes White Label Ativos</h2>
        <p className="text-neutral-400 text-sm mt-1">Consumo, status da assinatura e indicadores de uso.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Ativos</p></div>
          <p className="text-2xl font-bold text-green-400">{ativos}</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><TrendingUp size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">MRR</p></div>
          <p className="text-2xl font-bold text-blue-400">{fmtBRL(mrr)}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Total Clientes</p>
          <p className="text-2xl font-bold">{clientes.length}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Uptime Médio</p>
          <p className="text-2xl font-bold text-green-400">{mediaUp.toFixed(1)}%</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Cliente</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Plano</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Corridas</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Receita MRR</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Renovação</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Uptime</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
            </tr>
          </thead>
          <tbody>
            {clientes.map(c => {
              const cfg = statusCfg[c.status];
              const Icon = cfg.Icon;
              return (
                <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-medium flex items-center gap-2"><Globe size={13} className="text-blue-400" />{c.nome}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{c.plano}</td>
                  <td className="px-4 py-3 text-right text-neutral-300">{c.corridas.toLocaleString("pt-BR")}</td>
                  <td className="px-4 py-3 text-right font-semibold">{fmtBRL(c.receita)}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{fmtDate(c.renovacao)}</td>
                  <td className="px-4 py-3 text-right">
                    <span className={c.uptime >= 99 ? "text-green-400" : c.uptime > 0 ? "text-amber-400" : "text-neutral-500"}>{c.uptime > 0 ? `${c.uptime}%` : "—"}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
                      <Icon size={10} /> {cfg.label}
                    </span>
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

export default ClientesAtivos;
