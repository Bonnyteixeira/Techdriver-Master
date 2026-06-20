import { useState } from "react";
import { Clock, Headphones, MapPin } from "lucide-react";
import { fmtBRL } from "../../../../../lib/utils";

interface CorridaEspera {
  id: string;
  passageiro: string;
  telefone: string;
  origem: string;
  destino: string;
  canal: "CHAT" | "TELEFONE" | "WHATSAPP";
  valor: number;
  solicitadaEm: string;
  posicaFila: number;
}

const corridas: CorridaEspera[] = [
  { id: "e1", passageiro: "Fernanda Costa", telefone: "+55 31 9...", origem: "Floramar",   destino: "Centro",     canal: "TELEFONE",  valor: 22.00, solicitadaEm: "14:38", posicaFila: 1 },
  { id: "e2", passageiro: "Gustavo Neves",  telefone: "+55 11 9...", origem: "Osasco",     destino: "Paulista",   canal: "CHAT",      valor: 38.50, solicitadaEm: "14:39", posicaFila: 2 },
  { id: "e3", passageiro: "Beatriz Alves",  telefone: "+55 21 9...", origem: "Copacabana", destino: "Ipanema",    canal: "WHATSAPP",  valor: 15.00, solicitadaEm: "14:40", posicaFila: 3 },
  { id: "e4", passageiro: "Leonardo Souza", telefone: "+55 81 9...", origem: "Boa Viagem",  destino: "Piedade",   canal: "TELEFONE",  valor: 29.90, solicitadaEm: "14:42", posicaFila: 4 },
];

const canalCor: Record<string, string> = {
  CHAT:      "text-blue-400 bg-blue-900/20 border-blue-800/40",
  TELEFONE:  "text-green-400 bg-green-900/20 border-green-800/40",
  WHATSAPP:  "text-emerald-400 bg-emerald-900/20 border-emerald-800/40",
};

const CorridasEmEspera: React.FC = () => {
  const [atendendo, setAtendendo] = useState<string | null>(null);

  const atender = (id: string) => {
    setAtendendo(id);
    setTimeout(() => setAtendendo(null), 600);
  };

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Corridas em Espera</h2>
        <p className="text-neutral-400 text-sm mt-1">Fila de corridas aguardando um operador disponível.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Na Fila</p></div>
          <p className="text-2xl font-bold text-amber-400">{corridas.length}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Valor Total</p>
          <p className="text-2xl font-bold">{fmtBRL(corridas.reduce((s, c) => s + c.valor, 0))}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Tempo Maior Espera</p>
          <p className="text-2xl font-bold text-red-400">4 min</p>
        </div>
      </div>

      <div className="space-y-3">
        {corridas.map(c => (
          <div key={c.id} className="bg-neutral-900 border border-amber-900/20 rounded-xl p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="w-8 h-8 rounded-full bg-amber-900/30 border border-amber-800/40 flex items-center justify-center flex-shrink-0">
                  <span className="text-xs font-bold text-amber-400">#{c.posicaFila}</span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold text-sm">{c.passageiro}</span>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${canalCor[c.canal]}`}>{c.canal}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-neutral-400">
                    <MapPin size={9} className="text-green-400 flex-shrink-0" /><span className="truncate">{c.origem}</span>
                    <span className="text-neutral-600">→</span>
                    <MapPin size={9} className="text-red-400 flex-shrink-0" /><span className="truncate">{c.destino}</span>
                  </div>
                  <p className="text-xs text-neutral-600 mt-0.5">{c.telefone} · Aguardando desde {c.solicitadaEm}</p>
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-sm font-bold text-green-400 mb-2">{fmtBRL(c.valor)}</p>
                <button onClick={() => atender(c.id)} disabled={atendendo === c.id} className="flex items-center gap-1 px-2 py-1 text-xs bg-blue-900/30 border border-blue-800/40 text-blue-400 rounded-lg hover:bg-blue-900/50 disabled:opacity-40 transition-all">
                  <Headphones size={10} /> Atender
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default CorridasEmEspera;
