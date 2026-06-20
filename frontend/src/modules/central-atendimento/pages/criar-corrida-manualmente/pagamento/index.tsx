import { useState } from "react";
import { CreditCard, Banknote, Smartphone, Check } from "lucide-react";

interface FormaPagamento {
  id: string;
  nome: string;
  descricao: string;
  icone: React.ReactNode;
}

const formas: FormaPagamento[] = [
  { id: "cartao_credito", nome: "Cartão de Crédito", descricao: "Visa, Mastercard, Elo, Amex",   icone: <CreditCard size={20} /> },
  { id: "cartao_debito",  nome: "Cartão de Débito",  descricao: "Débito em conta na hora",        icone: <CreditCard size={20} /> },
  { id: "pix",            nome: "Pix",               descricao: "Transferência instantânea",      icone: <Smartphone size={20} /> },
  { id: "dinheiro",       nome: "Dinheiro",           descricao: "Pagamento em espécie ao motorista", icone: <Banknote size={20} /> },
];

const PagamentoCorrida: React.FC = () => {
  const [sel, setSel] = useState<string>("");

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Forma de Pagamento</h2>
        <p className="text-neutral-400 text-sm mt-1">Etapa 4 de 6 — Selecione como o passageiro irá pagar.</p>
      </div>

      <div className="space-y-2">
        {formas.map(f => (
          <button key={f.id} onClick={() => setSel(f.id)} className={`w-full text-left rounded-xl p-4 border transition-all flex items-center gap-4 ${sel === f.id ? "bg-blue-900/20 border-blue-700/60" : "bg-neutral-900 border-neutral-800 hover:border-neutral-700 hover:bg-neutral-800/50"}`}>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${sel === f.id ? "bg-blue-900/40 text-blue-400" : "bg-neutral-800 text-neutral-500"}`}>
              {f.icone}
            </div>
            <div className="flex-1">
              <p className={`font-semibold text-sm ${sel === f.id ? "text-blue-300" : "text-neutral-200"}`}>{f.nome}</p>
              <p className="text-xs text-neutral-500 mt-0.5">{f.descricao}</p>
            </div>
            {sel === f.id && <Check size={16} className="text-blue-400 flex-shrink-0" />}
          </button>
        ))}
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
        <p className="text-xs text-neutral-400 mb-2">Resumo do Pagamento</p>
        <div className="flex justify-between text-sm">
          <span className="text-neutral-400">Valor estimado:</span>
          <span className="font-semibold text-green-400">R$ 24,50</span>
        </div>
        <div className="flex justify-between text-sm mt-1">
          <span className="text-neutral-400">Forma selecionada:</span>
          <span>{sel ? formas.find(f => f.id === sel)?.nome : "—"}</span>
        </div>
      </div>

      <button disabled={!sel} className="px-4 py-2.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
        Confirmar Pagamento →
      </button>
    </div>
  );
};

export default PagamentoCorrida;
