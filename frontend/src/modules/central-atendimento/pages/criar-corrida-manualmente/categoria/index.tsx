import { useState } from "react";
import { Car, Bike, Package, Clock, Check } from "lucide-react";

interface Categoria {
  id: string;
  nome: string;
  descricao: string;
  preco: string;
  tempo: string;
  icone: React.ReactNode;
}

const categorias: Categoria[] = [
  { id: "economia",  nome: "Economia",   descricao: "Corridas econômicas com veículos compactos",        preco: "R$ 18–25",  tempo: "5–8 min", icone: <Car size={22} /> },
  { id: "confort",   nome: "Confort",    descricao: "Veículos maiores e ar condicionado garantido",      preco: "R$ 28–38",  tempo: "4–6 min", icone: <Car size={22} /> },
  { id: "mototaxi",  nome: "Mototáxi",   descricao: "Rápido e econômico para curtas distâncias",         preco: "R$ 10–18",  tempo: "2–4 min", icone: <Bike size={22} /> },
  { id: "entrega",   nome: "Entrega",    descricao: "Transporte de pacotes e documentos",                preco: "R$ 15–30",  tempo: "6–10 min",icone: <Package size={22} /> },
  { id: "agendada",  nome: "Agendada",   descricao: "Corrida programada para horário específico",        preco: "R$ 20–35",  tempo: "Agendado", icone: <Clock size={22} /> },
];

const CategoriaCorrida: React.FC = () => {
  const [sel, setSel] = useState<string>("");

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Escolher Categoria</h2>
        <p className="text-neutral-400 text-sm mt-1">Etapa 3 de 6 — Selecione o tipo de serviço para a corrida.</p>
      </div>

      <div className="space-y-2">
        {categorias.map(c => (
          <button key={c.id} onClick={() => setSel(c.id)} className={`w-full text-left rounded-xl p-4 border transition-all flex items-center gap-4 ${sel === c.id ? "bg-blue-900/20 border-blue-700/60" : "bg-neutral-900 border-neutral-800 hover:border-neutral-700 hover:bg-neutral-800/50"}`}>
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${sel === c.id ? "bg-blue-900/40 text-blue-400" : "bg-neutral-800 text-neutral-500"}`}>
              {c.icone}
            </div>
            <div className="flex-1 min-w-0">
              <p className={`font-semibold text-sm ${sel === c.id ? "text-blue-300" : "text-neutral-200"}`}>{c.nome}</p>
              <p className="text-xs text-neutral-500 mt-0.5">{c.descricao}</p>
              <div className="flex gap-3 text-xs text-neutral-600 mt-1">
                <span>{c.preco}</span>
                <span>·</span>
                <span>{c.tempo}</span>
              </div>
            </div>
            {sel === c.id && <Check size={16} className="text-blue-400 flex-shrink-0" />}
          </button>
        ))}
      </div>

      <button disabled={!sel} className="px-4 py-2.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
        Confirmar Categoria →
      </button>
    </div>
  );
};

export default CategoriaCorrida;
