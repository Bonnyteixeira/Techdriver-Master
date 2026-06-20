import { useState } from "react";
import { ArrowRightLeft, CheckCircle, XCircle } from "lucide-react";
import { fmtBRL, fmtDateTime } from "../../../../lib/utils";

type StatusTransf = "APROVADA" | "PENDENTE" | "RECUSADA";

interface Transferencia {
  id: string;
  corridaId: string;
  motoristaOrigem: string;
  motoristaDestino: string;
  passageiro: string;
  valor: number;
  motivo: string;
  solicitadaEm: string;
  status: StatusTransf;
}

const transferencias: Transferencia[] = [
  { id: "t1", corridaId: "c001", motoristaOrigem: "Carlos Santos",   motoristaDestino: "Pedro Lima",    passageiro: "Ana Gomes",     valor: 35.90, motivo: "Problema mecânico",    solicitadaEm: "2026-06-13T09:15:00Z", status: "APROVADA" },
  { id: "t2", corridaId: "c002", motoristaOrigem: "Maria Oliveira",  motoristaDestino: "João Costa",    passageiro: "Roberto Silva", valor: 22.50, motivo: "Emergência pessoal",   solicitadaEm: "2026-06-13T10:30:00Z", status: "PENDENTE" },
  { id: "t3", corridaId: "c003", motoristaOrigem: "Ricardo Pereira", motoristaDestino: "Lucas Mendes",  passageiro: "Sandra Lima",   valor: 48.00, motivo: "Acidente",             solicitadaEm: "2026-06-13T11:00:00Z", status: "APROVADA" },
  { id: "t4", corridaId: "c004", motoristaOrigem: "Fernanda Costa",  motoristaDestino: "Gustavo Neves", passageiro: "Paulo Souza",   valor: 15.30, motivo: "Sem justificativa",    solicitadaEm: "2026-06-13T11:45:00Z", status: "RECUSADA" },
  { id: "t5", corridaId: "c005", motoristaOrigem: "Eduardo Alves",   motoristaDestino: "Marcos Vieira", passageiro: "Lúcia Melo",    valor: 62.00, motivo: "Doença",               solicitadaEm: "2026-06-13T12:20:00Z", status: "PENDENTE" },
];

const statusCfg: Record<StatusTransf, string> = {
  APROVADA: "text-green-400 bg-green-900/20 border-green-800/40",
  PENDENTE: "text-amber-400 bg-amber-900/20 border-amber-800/40",
  RECUSADA: "text-red-400 bg-red-900/20 border-red-800/40",
};

const Transferencias: React.FC = () => {
  const [lista, setLista] = useState(transferencias);
  const [processando, setProcessando] = useState<string | null>(null);

  const aprovar = (id: string) => {
    setProcessando(id);
    setTimeout(() => {
      setLista(prev => prev.map(t => t.id === id ? { ...t, status: "APROVADA" as StatusTransf } : t));
      setProcessando(null);
    }, 800);
  };

  const recusar = (id: string) => {
    setProcessando(id);
    setTimeout(() => {
      setLista(prev => prev.map(t => t.id === id ? { ...t, status: "RECUSADA" as StatusTransf } : t));
      setProcessando(null);
    }, 800);
  };

  const aprovadas = lista.filter(t => t.status === "APROVADA").length;
  const pendentes = lista.filter(t => t.status === "PENDENTE").length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Transferências de Corrida</h2>
        <p className="text-neutral-400 text-sm mt-1">Gerenciamento das transferências de corridas entre motoristas.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><ArrowRightLeft size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Total</p></div>
          <p className="text-2xl font-bold text-blue-400">{lista.length}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Pendentes</p>
          <p className="text-2xl font-bold text-amber-400">{pendentes}</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Aprovadas</p>
          <p className="text-2xl font-bold text-green-400">{aprovadas}</p>
        </div>
      </div>

      <div className="space-y-3">
        {lista.map(t => (
          <div key={t.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-2">
                  <span className="font-mono text-xs text-neutral-500">{t.corridaId}</span>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${statusCfg[t.status]}`}>{t.status}</span>
                </div>
                <div className="flex items-center gap-2 text-sm mb-1">
                  <span className="text-neutral-400">{t.motoristaOrigem}</span>
                  <ArrowRightLeft size={12} className="text-neutral-600" />
                  <span className="text-neutral-300 font-medium">{t.motoristaDestino}</span>
                </div>
                <p className="text-xs text-neutral-500">Passageiro: {t.passageiro} · Motivo: {t.motivo}</p>
                <p className="text-xs text-neutral-600 mt-0.5">{fmtDateTime(t.solicitadaEm)}</p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-sm font-bold text-green-400 mb-2">{fmtBRL(t.valor)}</p>
                {t.status === "PENDENTE" && (
                  <div className="flex gap-1">
                    <button onClick={() => aprovar(t.id)} disabled={processando === t.id} className="flex items-center gap-1 px-2 py-1 text-xs bg-green-900/30 border border-green-800/40 text-green-400 rounded hover:bg-green-900/50 disabled:opacity-40 transition-all">
                      <CheckCircle size={10} /> Aprovar
                    </button>
                    <button onClick={() => recusar(t.id)} disabled={processando === t.id} className="flex items-center gap-1 px-2 py-1 text-xs bg-red-900/30 border border-red-800/40 text-red-400 rounded hover:bg-red-900/50 disabled:opacity-40 transition-all">
                      <XCircle size={10} /> Recusar
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Transferencias;
