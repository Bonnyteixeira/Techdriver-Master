import { useState } from "react";
import { AlertCircle, CheckCircle, Clock, Send } from "lucide-react";
import { fmtBRL, fmtDate } from "../../../../../lib/utils";

type StatusCob = "PAGO" | "PENDENTE" | "ATRASADO" | "NEGOCIANDO";

interface CobrancaFranquia {
  id: string;
  franquia: string;
  cidade: string;
  descricao: string;
  valor: number;
  vencimento: string;
  tentativas: number;
  status: StatusCob;
}

const cobrancas: CobrancaFranquia[] = [
  { id: "cf1", franquia: "TechDriver BH",       cidade: "Belo Horizonte/MG", descricao: "Royalties Jun/2026",       valor: 3977, vencimento: "2026-06-15", tentativas: 0, status: "PENDENTE" },
  { id: "cf2", franquia: "TechDriver SP Norte",  cidade: "São Paulo/SP",      descricao: "Royalties Jun/2026",       valor: 5199, vencimento: "2026-06-15", tentativas: 0, status: "PAGO" },
  { id: "cf3", franquia: "TechDriver Campinas",  cidade: "Campinas/SP",       descricao: "Royalties Jun/2026",       valor: 2793, vencimento: "2026-06-15", tentativas: 0, status: "PENDENTE" },
  { id: "cf4", franquia: "TechDriver Goiânia",   cidade: "Goiânia/GO",        descricao: "Royalties Abr/2026",       valor: 1941, vencimento: "2026-04-20", tentativas: 3, status: "ATRASADO" },
  { id: "cf5", franquia: "TechDriver Salvador",  cidade: "Salvador/BA",       descricao: "Royalties Mai/2026",       valor: 1690, vencimento: "2026-05-20", tentativas: 2, status: "NEGOCIANDO" },
];

const statusCfg: Record<StatusCob, { cls: string; Icon: React.ElementType; label: string }> = {
  PAGO:       { cls: "text-green-400 bg-green-900/20 border-green-800/40",   Icon: CheckCircle, label: "Pago" },
  PENDENTE:   { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40",   Icon: Clock,       label: "Pendente" },
  ATRASADO:   { cls: "text-red-400 bg-red-900/20 border-red-800/40",         Icon: AlertCircle, label: "Atrasado" },
  NEGOCIANDO: { cls: "text-blue-400 bg-blue-900/20 border-blue-800/40",      Icon: Clock,       label: "Negociando" },
};

const CobrancasFranquias: React.FC = () => {
  const [cobrancasState, setCobrancasState] = useState(cobrancas);
  const [notificando, setNotificando] = useState<string | null>(null);

  const notificar = (id: string) => {
    setNotificando(id);
    setTimeout(() => {
      setCobrancasState(prev => prev.map(c => c.id === id ? { ...c, tentativas: c.tentativas + 1 } : c));
      setNotificando(null);
    }, 800);
  };

  const totalPendente = cobrancasState.filter(c => c.status !== "PAGO").reduce((s, c) => s + c.valor, 0);
  const totalRecebido = cobrancasState.filter(c => c.status === "PAGO").reduce((s, c) => s + c.valor, 0);
  const atrasados     = cobrancasState.filter(c => c.status === "ATRASADO").length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Cobranças de Franquias</h2>
        <p className="text-neutral-400 text-sm mt-1">Gestão financeira, royalties, inadimplência e recebimentos.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">A Receber</p></div>
          <p className="text-2xl font-bold text-amber-400">{fmtBRL(totalPendente)}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Recebido</p></div>
          <p className="text-2xl font-bold text-green-400">{fmtBRL(totalRecebido)}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><AlertCircle size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Atrasadas</p></div>
          <p className="text-2xl font-bold text-red-400">{atrasados}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Franquia</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Cidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Descrição</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Vencimento</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Valor</th>
              <th className="text-center px-4 py-3 text-xs text-neutral-400 uppercase">Tentativas</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Ação</th>
            </tr>
          </thead>
          <tbody>
            {cobrancasState.map(c => {
              const cfg = statusCfg[c.status];
              const Icon = cfg.Icon;
              return (
                <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-medium">{c.franquia}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{c.cidade}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{c.descricao}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{fmtDate(c.vencimento)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{fmtBRL(c.valor)}</td>
                  <td className="px-4 py-3 text-center text-neutral-400 text-xs">{c.tentativas}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
                      <Icon size={10} /> {cfg.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {c.status !== "PAGO" && (
                      <button onClick={() => notificar(c.id)} disabled={notificando === c.id} className="flex items-center gap-1 px-2 py-1 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded hover:bg-neutral-700 disabled:opacity-40 transition-all">
                        <Send size={10} /> {notificando === c.id ? "..." : "Notificar"}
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

export default CobrancasFranquias;
