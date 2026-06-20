import { Headphones, RefreshCw, MapPin } from "lucide-react";
import { fmtBRL } from "../../../../../lib/utils";

interface CorridaAtend {
  id: string;
  passageiro: string;
  origem: string;
  destino: string;
  operador: string;
  canal: "CHAT" | "TELEFONE" | "WHATSAPP";
  valor: number;
  iniciadaEm: string;
}

const corridas: CorridaAtend[] = [
  { id: "ca1", passageiro: "Ana Gomes",     origem: "Centro",       destino: "Savassi",      operador: "Maria Santos", canal: "CHAT",      valor: 28.50, iniciadaEm: "14:30" },
  { id: "ca2", passageiro: "Pedro Costa",   origem: "Lourdes",      destino: "Pampulha",     operador: "João Silva",   canal: "TELEFONE",  valor: 45.00, iniciadaEm: "14:22" },
  { id: "ca3", passageiro: "Lúcia Melo",    origem: "Belvedere",    destino: "Buritis",      operador: "Ana Lima",     canal: "WHATSAPP",  valor: 32.00, iniciadaEm: "14:15" },
  { id: "ca4", passageiro: "Roberto Alves", origem: "Contagem",     destino: "BH Centro",    operador: "Maria Santos", canal: "CHAT",      valor: 55.90, iniciadaEm: "14:05" },
];

const canalCor: Record<string, string> = {
  CHAT:      "text-blue-400 bg-blue-900/20 border-blue-800/40",
  TELEFONE:  "text-green-400 bg-green-900/20 border-green-800/40",
  WHATSAPP:  "text-emerald-400 bg-emerald-900/20 border-emerald-800/40",
};

const CorridasEmAtendimento: React.FC = () => (
  <div className="flex flex-col gap-6 text-white">
    <div className="flex items-center justify-between">
      <div>
        <h2 className="text-2xl font-bold">Corridas em Atendimento</h2>
        <p className="text-neutral-400 text-sm mt-1">Corridas que estão sendo tratadas por operadores agora.</p>
      </div>
      <button className="flex items-center gap-1 px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 transition-all">
        <RefreshCw size={12} /> Atualizar
      </button>
    </div>

    <div className="grid grid-cols-3 gap-4">
      <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-1"><Headphones size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Em Atendimento</p></div>
        <p className="text-2xl font-bold text-blue-400">{corridas.length}</p>
      </div>
      <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
        <p className="text-xs text-neutral-400 mb-1">Valor Total</p>
        <p className="text-2xl font-bold text-green-400">{fmtBRL(corridas.reduce((s, c) => s + c.valor, 0))}</p>
      </div>
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
        <p className="text-xs text-neutral-400 mb-1">Operadores Ativos</p>
        <p className="text-2xl font-bold">{new Set(corridas.map(c => c.operador)).size}</p>
      </div>
    </div>

    <div className="space-y-3">
      {corridas.map(c => (
        <div key={c.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-semibold text-sm">{c.passageiro}</span>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${canalCor[c.canal]}`}>{c.canal}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-neutral-400">
                <MapPin size={9} className="text-green-400" />{c.origem}
                <span className="text-neutral-600">→</span>
                <MapPin size={9} className="text-red-400" />{c.destino}
              </div>
              <p className="text-xs text-neutral-600 mt-0.5">Operador: {c.operador} · Desde {c.iniciadaEm}</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-bold text-green-400">{fmtBRL(c.valor)}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  </div>
);

export default CorridasEmAtendimento;
