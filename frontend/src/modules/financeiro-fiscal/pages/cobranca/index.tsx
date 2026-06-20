import { useState } from "react";
import { AlertCircle, CheckCircle, Clock, Send, RefreshCw } from "lucide-react";
import { fmtBRL, fmtDate } from "../../../../lib/utils";

type StatusCob = "ABERTO" | "VENCIDO" | "PAGO" | "NEGOCIANDO";

interface Cobranca {
  id: string;
  devedor: string;
  tipo: "FRANQUIA" | "WHITE_LABEL" | "MOTORISTA";
  descricao: string;
  valor: number;
  vencimento: string;
  tentativas: number;
  status: StatusCob;
}

const mockCobrancas: Cobranca[] = [
  { id: "c1", devedor: "Franquia Goiânia",    tipo: "FRANQUIA",     descricao: "Royalties Jun/2026",          valor: 3200, vencimento: "2026-06-05", tentativas: 2, status: "VENCIDO" },
  { id: "c2", devedor: "TaxiNow Corp",         tipo: "WHITE_LABEL",  descricao: "Mensalidade plataforma",      valor: 9800, vencimento: "2026-06-01", tentativas: 3, status: "NEGOCIANDO" },
  { id: "c3", devedor: "Carlos Motorista",     tipo: "MOTORISTA",    descricao: "Débito de saldo negativo",    valor: 85,   vencimento: "2026-06-10", tentativas: 1, status: "VENCIDO" },
  { id: "c4", devedor: "EntregaRápida ME",     tipo: "WHITE_LABEL",  descricao: "Mensalidade Basic",           valor: 980,  vencimento: "2026-06-20", tentativas: 0, status: "ABERTO" },
  { id: "c5", devedor: "Franquia Salvador",    tipo: "FRANQUIA",     descricao: "Royalties Mai/2026",          valor: 1700, vencimento: "2026-05-31", tentativas: 4, status: "PAGO" },
  { id: "c6", devedor: "Franquia Campinas",    tipo: "FRANQUIA",     descricao: "Royalties Jun/2026",          valor: 2400, vencimento: "2026-06-20", tentativas: 0, status: "ABERTO" },
];

const statusCfg: Record<StatusCob, { cls: string; Icon: React.ElementType; label: string }> = {
  ABERTO:      { cls: "text-blue-400 bg-blue-900/20 border-blue-800/40",     Icon: Clock,        label: "Aberto" },
  VENCIDO:     { cls: "text-red-400 bg-red-900/20 border-red-800/40",        Icon: AlertCircle,  label: "Vencido" },
  PAGO:        { cls: "text-green-400 bg-green-900/20 border-green-800/40",  Icon: CheckCircle,  label: "Pago" },
  NEGOCIANDO:  { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40",  Icon: RefreshCw,    label: "Negociando" },
};

const Cobranca: React.FC = () => {
  const [cobrancas, setCobrancas] = useState<Cobranca[]>(mockCobrancas);
  const [enviando, setEnviando] = useState<string | null>(null);

  const notificar = (id: string) => {
    setEnviando(id);
    setTimeout(() => {
      setCobrancas(prev => prev.map(c => c.id === id ? { ...c, tentativas: c.tentativas + 1 } : c));
      setEnviando(null);
    }, 800);
  };

  const totalVencido   = cobrancas.filter(c => c.status === "VENCIDO").reduce((s, c) => s + c.valor, 0);
  const totalAberto    = cobrancas.filter(c => c.status === "ABERTO").reduce((s, c) => s + c.valor, 0);
  const totalVencidas  = cobrancas.filter(c => c.status === "VENCIDO").length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Cobrança</h2>
        <p className="text-neutral-400 text-sm mt-1">Controle de inadimplência, faturamento e processos de cobrança.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><AlertCircle size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Inadimplência</p></div>
          <p className="text-2xl font-bold text-red-400">{fmtBRL(totalVencido)}</p>
          <p className="text-xs text-neutral-500 mt-1">{totalVencidas} cobrança(s) vencida(s)</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Em Aberto</p></div>
          <p className="text-2xl font-bold text-blue-400">{fmtBRL(totalAberto)}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Total de Casos</p>
          <p className="text-2xl font-bold">{cobrancas.filter(c => c.status !== "PAGO").length}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Devedor</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tipo</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Descrição</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Vencimento</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Valor</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Tentativas</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ação</th>
            </tr>
          </thead>
          <tbody>
            {cobrancas.map(c => {
              const cfg = statusCfg[c.status];
              const Icon = cfg.Icon;
              return (
                <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-medium">{c.devedor}</td>
                  <td className="px-4 py-3">
                    <span className="text-xs text-neutral-400">{c.tipo.replace("_", " ")}</span>
                  </td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{c.descricao}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{fmtDate(c.vencimento)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{fmtBRL(c.valor)}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs text-center">{c.tentativas}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
                      <Icon size={10} /> {cfg.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {c.status !== "PAGO" && (
                      <button onClick={() => notificar(c.id)} disabled={enviando === c.id} className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 disabled:opacity-40 transition-all">
                        <Send size={10} /> {enviando === c.id ? "..." : "Notificar"}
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

export default Cobranca;
