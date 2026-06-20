import { useState } from "react";
import { FileText } from "lucide-react";

const sugestoes = [
  "Passageiro com mobilidade reduzida",
  "Aguardar no lobby do prédio",
  "Passageiro aguardando com criança",
  "Local de difícil acesso — ligar antes",
  "Pet no veículo",
];

const Observacoes: React.FC = () => {
  const [obs, setObs] = useState("");

  const adicionar = (s: string) => {
    setObs(prev => prev ? `${prev}\n${s}` : s);
  };

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Observações</h2>
        <p className="text-neutral-400 text-sm mt-1">Etapa 5 de 6 — Adicione instruções especiais para o motorista (opcional).</p>
      </div>

      <div>
        <label className="text-xs text-neutral-400 mb-1 block">Observações Livres</label>
        <textarea
          value={obs}
          onChange={e => setObs(e.target.value)}
          rows={5}
          placeholder="Ex: Passageiro com bagagem extra, aguardar até 3 minutos..."
          className="w-full px-3 py-2.5 text-sm bg-neutral-800 border border-neutral-700 text-white rounded-lg focus:outline-none focus:border-blue-500 resize-none"
        />
        <p className="text-xs text-neutral-600 mt-1">{obs.length} caracteres</p>
      </div>

      <div>
        <p className="text-xs text-neutral-400 mb-2">Sugestões Rápidas</p>
        <div className="flex flex-wrap gap-2">
          {sugestoes.map(s => (
            <button key={s} onClick={() => adicionar(s)} className="px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 hover:border-neutral-600 transition-all flex items-center gap-1.5">
              <FileText size={10} /> {s}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-2">
        <button className="px-4 py-2.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">Confirmar Observações →</button>
        <button onClick={() => setObs("")} disabled={!obs} className="px-4 py-2 text-sm bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 disabled:opacity-40 transition-all">Limpar</button>
      </div>
    </div>
  );
};

export default Observacoes;
