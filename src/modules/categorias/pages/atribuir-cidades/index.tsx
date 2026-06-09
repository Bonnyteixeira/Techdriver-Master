import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle } from "lucide-react";

const categorias = ["TechDriver Econômico", "TechDriver Executivo", "TechDriver Premium", "TechDriver Mototáxi", "TechDriver Entrega"];

const cidades = [
  { id: "C-001", nome: "Catanduva/SP" },
  { id: "C-002", nome: "Araraquara/SP" },
  { id: "C-003", nome: "Ribeirão Preto/SP" },
  { id: "C-004", nome: "São José do Rio Preto/SP" },
  { id: "C-005", nome: "Campinas/SP" },
  { id: "C-006", nome: "Bauru/SP" },
];

const AtribuirCidades: React.FC = () => {
  const navigate = useNavigate();
  const [categoriaSelecionada, setCategoriaSelecionada] = useState(categorias[0]);
  const [selecionadas, setSelecionadas] = useState<string[]>(["C-001", "C-002", "C-003"]);
  const [saved, setSaved] = useState(false);

  const toggle = (id: string) => {
    setSelecionadas((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="p-6 space-y-6 text-white">
      <button onClick={() => navigate(-1)} className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm">
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold">Atribuir Cidades</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Defina em quais cidades cada categoria de serviço está disponível.
        </p>
      </div>

      <div className="flex flex-col gap-1.5 max-w-xs">
        <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Categoria</label>
        <select
          value={categoriaSelecionada}
          onChange={(e) => setCategoriaSelecionada(e.target.value)}
          className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors"
        >
          {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {saved && (
        <div className="flex items-center gap-2 p-3 bg-emerald-900/30 border border-emerald-800/50 rounded-xl max-w-xs">
          <CheckCircle size={16} className="text-emerald-400" />
          <p className="text-emerald-300 text-sm">Cidades atualizadas!</p>
        </div>
      )}

      <div className="flex flex-col gap-2 max-w-xs">
        {cidades.map((c) => (
          <label key={c.id} className="flex items-center gap-3 p-3 bg-neutral-900 border border-neutral-800 rounded-xl cursor-pointer hover:border-neutral-600 transition-colors">
            <input
              type="checkbox"
              checked={selecionadas.includes(c.id)}
              onChange={() => toggle(c.id)}
              className="w-4 h-4 accent-[#0055FF]"
            />
            <span className="text-sm text-white">{c.nome}</span>
          </label>
        ))}
      </div>

      <button
        onClick={handleSave}
        className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-[#0055FF] text-white border border-[#0047DD] hover:bg-[#1A6BFF] transition-all"
      >
        Salvar Configuração
      </button>
    </div>
  );
};

export default AtribuirCidades;
