import { useState } from "react";
import { Settings, CheckCircle, XCircle, Plus } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";

interface Regra {
  id: string;
  nome: string;
  tipo: "DESCONTO" | "BONUS" | "PENALIDADE" | "CORRECAO";
  gatilho: string;
  valor: number;
  valorTipo: "FIXO" | "PERCENTUAL";
  ativo: boolean;
  ultimaExecucao?: string;
}

const regrasIniciais: Regra[] = [
  { id: "R001", nome: "Bônus motorista 5 estrelas",     tipo: "BONUS",      gatilho: "Avaliação ≥ 4.9 por 30 dias",       valor: 50,   valorTipo: "FIXO",       ativo: true,  ultimaExecucao: "2026-06-01" },
  { id: "R002", nome: "Desconto fidelidade passageiro", tipo: "DESCONTO",   gatilho: "> 50 corridas no mês",               valor: 5,    valorTipo: "PERCENTUAL", ativo: true,  ultimaExecucao: "2026-06-01" },
  { id: "R003", nome: "Penalidade cancelamento",        tipo: "PENALIDADE", gatilho: "> 5 cancelamentos em 7 dias",        valor: 10,   valorTipo: "FIXO",       ativo: false, ultimaExecucao: "2026-05-15" },
  { id: "R004", nome: "Correção taxa especial",         tipo: "CORRECAO",   gatilho: "Feriados e eventos programados",     valor: 20,   valorTipo: "PERCENTUAL", ativo: true,  ultimaExecucao: "2026-06-12" },
  { id: "R005", nome: "Bônus pico de demanda",          tipo: "BONUS",      gatilho: "Demanda > 200% da média horária",    valor: 15,   valorTipo: "PERCENTUAL", ativo: true,  ultimaExecucao: "2026-06-13" },
];

const tipoCor: Record<Regra["tipo"], string> = {
  BONUS:      "text-green-400 bg-green-900/20 border-green-800/40",
  DESCONTO:   "text-blue-400 bg-blue-900/20 border-blue-800/40",
  PENALIDADE: "text-red-400 bg-red-900/20 border-red-800/40",
  CORRECAO:   "text-amber-400 bg-amber-900/20 border-amber-800/40",
};

const AjustesAutomaticos: React.FC = () => {
  const [regras, setRegras] = useState<Regra[]>(regrasIniciais);

  const toggleAtivo = (id: string) => {
    setRegras(prev => prev.map(r => r.id === id ? { ...r, ativo: !r.ativo } : r));
  };

  const ativas   = regras.filter(r => r.ativo).length;
  const inativas = regras.filter(r => !r.ativo).length;

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Ajustes Automáticos</h2>
          <p className="text-neutral-400 text-sm mt-1">Regras de correção, bônus e penalidades automáticas.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Nova Regra
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Regras Ativas</p></div>
          <p className="text-2xl font-bold text-green-400">{ativas}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><XCircle size={16} className="text-neutral-500" /><p className="text-xs text-neutral-400">Inativas</p></div>
          <p className="text-2xl font-bold text-neutral-500">{inativas}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Settings size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Total de Regras</p></div>
          <p className="text-2xl font-bold">{regras.length}</p>
        </div>
      </div>

      <div className="space-y-3">
        {regras.map(r => (
          <div key={r.id} className={`bg-neutral-900 border rounded-xl p-4 transition-all ${r.ativo ? "border-neutral-800" : "border-neutral-800/50 opacity-60"}`}>
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-1">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${tipoCor[r.tipo]}`}>{r.tipo}</span>
                  <h3 className="font-semibold text-sm text-white">{r.nome}</h3>
                </div>
                <p className="text-xs text-neutral-500 mb-2">Gatilho: {r.gatilho}</p>
                <div className="flex items-center gap-4 text-xs text-neutral-400">
                  <span>Valor: <strong className="text-white">{r.valorTipo === "PERCENTUAL" ? `${r.valor}%` : fmtBRL(r.valor)}</strong></span>
                  {r.ultimaExecucao && <span>Última execução: {new Date(r.ultimaExecucao).toLocaleDateString("pt-BR")}</span>}
                </div>
              </div>
              <button
                onClick={() => toggleAtivo(r.id)}
                className={`ml-4 px-3 py-1.5 text-xs rounded-lg border transition-all ${r.ativo ? "bg-green-900/30 text-green-400 border-green-800/40 hover:bg-red-900/30 hover:text-red-400 hover:border-red-800/40" : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:bg-green-900/30 hover:text-green-400 hover:border-green-800/40"}`}
              >
                {r.ativo ? "Ativo" : "Inativo"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AjustesAutomaticos;
