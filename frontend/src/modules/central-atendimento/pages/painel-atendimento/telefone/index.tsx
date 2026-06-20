import { useState } from "react";
import { Phone, PhoneCall, PhoneMissed, Clock } from "lucide-react";
import { fmtDateTime } from "../../../../../lib/utils";

type StatusChamada = "EM_ANDAMENTO" | "AGUARDANDO" | "ENCERRADA";

interface Chamada {
  id: string;
  numero: string;
  nome: string;
  tipo: "PASSAGEIRO" | "MOTORISTA";
  status: StatusChamada;
  inicio: string;
  duracao: string | null;
  operador: string | null;
}

const chamadas: Chamada[] = [
  { id: "ch1", numero: "+55 31 9 8888-1234", nome: "Ana Gomes",     tipo: "PASSAGEIRO", status: "EM_ANDAMENTO", inicio: "2026-06-13T14:28:00Z", duracao: null,     operador: "Maria Santos" },
  { id: "ch2", numero: "+55 11 9 7777-5678", nome: "Carlos Lima",   tipo: "MOTORISTA",  status: "AGUARDANDO",   inicio: "2026-06-13T14:31:00Z", duracao: null,     operador: null },
  { id: "ch3", numero: "+55 31 9 6666-9012", nome: "Pedro Costa",   tipo: "PASSAGEIRO", status: "AGUARDANDO",   inicio: "2026-06-13T14:33:00Z", duracao: null,     operador: null },
  { id: "ch4", numero: "+55 81 9 5555-3456", nome: "Lúcia Martins", tipo: "PASSAGEIRO", status: "ENCERRADA",    inicio: "2026-06-13T13:50:00Z", duracao: "4m 22s",  operador: "João Silva" },
  { id: "ch5", numero: "+55 85 9 4444-7890", nome: "Roberto Alves", tipo: "MOTORISTA",  status: "ENCERRADA",    inicio: "2026-06-13T13:20:00Z", duracao: "7m 01s",  operador: "Ana Lima" },
];

const statusCfg: Record<StatusChamada, { cls: string; icon: React.ReactNode; label: string }> = {
  EM_ANDAMENTO: { cls: "text-green-400 bg-green-900/20 border-green-800/40",   icon: <PhoneCall size={10} />, label: "Em Andamento" },
  AGUARDANDO:   { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40",   icon: <Clock size={10} />,     label: "Aguardando" },
  ENCERRADA:    { cls: "text-neutral-500 bg-neutral-800 border-neutral-700",   icon: <PhoneMissed size={10} />,label: "Encerrada" },
};

const TelefoneAtendimento: React.FC = () => {
  const [lista, setLista] = useState(chamadas);
  const [processando, setProcessando] = useState<string | null>(null);

  const atender = (id: string) => {
    setProcessando(id);
    setTimeout(() => {
      setLista(prev => prev.map(c => c.id === id ? { ...c, status: "EM_ANDAMENTO" as StatusChamada, operador: "Você" } : c));
      setProcessando(null);
    }, 600);
  };

  const emAndamento = lista.filter(c => c.status === "EM_ANDAMENTO").length;
  const aguardando  = lista.filter(c => c.status === "AGUARDANDO").length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Atendimento Telefônico</h2>
        <p className="text-neutral-400 text-sm mt-1">Gerenciamento de chamadas recebidas e em andamento.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><PhoneCall size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Em Andamento</p></div>
          <p className="text-2xl font-bold text-green-400">{emAndamento}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Na Fila</p></div>
          <p className="text-2xl font-bold text-amber-400">{aguardando}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Phone size={16} className="text-neutral-400" /><p className="text-xs text-neutral-400">Total Hoje</p></div>
          <p className="text-2xl font-bold">{lista.length}</p>
        </div>
      </div>

      <div className="space-y-3">
        {lista.map(c => {
          const cfg = statusCfg[c.status];
          return (
            <div key={c.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex items-center gap-4">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${c.status === "EM_ANDAMENTO" ? "bg-green-900/30 border border-green-800/40" : c.status === "AGUARDANDO" ? "bg-amber-900/30 border border-amber-800/40" : "bg-neutral-800 border border-neutral-700"}`}>
                <Phone size={14} className={c.status === "EM_ANDAMENTO" ? "text-green-400" : c.status === "AGUARDANDO" ? "text-amber-400" : "text-neutral-600"} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="font-medium text-sm">{c.nome}</span>
                  <span className={`text-xs px-1.5 py-0.5 rounded ${c.tipo === "PASSAGEIRO" ? "bg-blue-900/30 text-blue-400" : "bg-green-900/30 text-green-400"}`}>{c.tipo}</span>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>{cfg.icon} {cfg.label}</span>
                </div>
                <p className="text-xs text-neutral-500">{c.numero}</p>
                <p className="text-xs text-neutral-600">{fmtDateTime(c.inicio)}{c.duracao ? ` · Duração: ${c.duracao}` : ""}{c.operador ? ` · Operador: ${c.operador}` : ""}</p>
              </div>
              {c.status === "AGUARDANDO" && (
                <button onClick={() => atender(c.id)} disabled={processando === c.id} className="flex items-center gap-1 px-3 py-1.5 text-xs bg-green-900/30 border border-green-800/40 text-green-400 rounded-lg hover:bg-green-900/50 disabled:opacity-40 transition-all flex-shrink-0">
                  <PhoneCall size={11} /> Atender
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default TelefoneAtendimento;
