import { CheckCircle } from "lucide-react";
import { fmtBRL } from "../../../../../lib/utils";

interface CorridaFinalizada {
  id: string;
  passageiro: string;
  motorista: string;
  origem: string;
  destino: string;
  canal: "CHAT" | "TELEFONE" | "WHATSAPP" | "APP";
  valor: number;
  encerradaEm: string;
  operador: string;
  avaliacao: number | null;
}

const corridas: CorridaFinalizada[] = [
  { id: "f1", passageiro: "Ana Gomes",      motorista: "Carlos Silva",   origem: "Centro",     destino: "Savassi",   canal: "CHAT",     valor: 28.50, encerradaEm: "14:10", operador: "Maria Santos", avaliacao: 5 },
  { id: "f2", passageiro: "Pedro Costa",    motorista: "João Lima",      origem: "Lourdes",    destino: "Pampulha",  canal: "TELEFONE", valor: 45.00, encerradaEm: "13:55", operador: "João Silva",   avaliacao: 4 },
  { id: "f3", passageiro: "Lúcia Melo",     motorista: "Pedro Santos",   origem: "Belvedere",  destino: "Buritis",   canal: "WHATSAPP", valor: 32.00, encerradaEm: "13:40", operador: "Ana Lima",     avaliacao: 5 },
  { id: "f4", passageiro: "Roberto Alves",  motorista: "André Costa",    origem: "Contagem",   destino: "BH Centro", canal: "APP",      valor: 55.90, encerradaEm: "13:20", operador: "Maria Santos", avaliacao: null },
  { id: "f5", passageiro: "Fernanda Lima",  motorista: "Marcos Vieira",  origem: "Floresta",   destino: "Gutierrez", canal: "TELEFONE", valor: 19.80, encerradaEm: "12:55", operador: "João Silva",   avaliacao: 3 },
];

const canalCor: Record<string, string> = {
  CHAT:      "text-blue-400 bg-blue-900/20 border-blue-800/40",
  TELEFONE:  "text-green-400 bg-green-900/20 border-green-800/40",
  WHATSAPP:  "text-emerald-400 bg-emerald-900/20 border-emerald-800/40",
  APP:       "text-neutral-400 bg-neutral-800 border-neutral-700",
};

const CorridasFinalizadas: React.FC = () => {
  const totalReceita = corridas.reduce((s, c) => s + c.valor, 0);
  const mediaAval    = (corridas.filter(c => c.avaliacao).reduce((s, c) => s + (c.avaliacao ?? 0), 0) / corridas.filter(c => c.avaliacao).length).toFixed(1);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Corridas Finalizadas</h2>
        <p className="text-neutral-400 text-sm mt-1">Corridas criadas pela central e já encerradas hoje.</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Finalizadas</p></div>
          <p className="text-2xl font-bold text-green-400">{corridas.length}</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Receita Total</p>
          <p className="text-2xl font-bold text-blue-400">{fmtBRL(totalReceita)}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <p className="text-xs text-neutral-400 mb-1">Avaliação Média</p>
          <p className="text-2xl font-bold text-amber-400">{mediaAval} ★</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Passageiro</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Trajeto</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Canal</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Operador</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Valor</th>
              <th className="text-right px-4 py-3 text-xs text-neutral-400 uppercase">Avaliação</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase">Encerrada</th>
            </tr>
          </thead>
          <tbody>
            {corridas.map(c => (
              <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3">
                  <p className="font-medium">{c.passageiro}</p>
                  <p className="text-xs text-neutral-500">{c.motorista}</p>
                </td>
                <td className="px-4 py-3 text-xs text-neutral-400">{c.origem} → {c.destino}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${canalCor[c.canal]}`}>{c.canal}</span>
                </td>
                <td className="px-4 py-3 text-xs text-neutral-400">{c.operador}</td>
                <td className="px-4 py-3 text-right text-green-400 font-semibold">{fmtBRL(c.valor)}</td>
                <td className="px-4 py-3 text-right text-amber-400">{c.avaliacao ? `${c.avaliacao} ★` : "—"}</td>
                <td className="px-4 py-3 text-xs text-neutral-500">{c.encerradaEm}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CorridasFinalizadas;
