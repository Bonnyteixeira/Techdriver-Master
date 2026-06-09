import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, Trash2, CheckCircle } from "lucide-react";

const categoriasMock = [
  { id: "CAT-001", nome: "TechDriver Econômico" },
  { id: "CAT-002", nome: "TechDriver Executivo" },
  { id: "CAT-003", nome: "TechDriver Premium" },
  { id: "CAT-004", nome: "TechDriver Mototáxi" },
];

const atributosPadrao: Record<string, string[]> = {
  "CAT-001": ["Ar-condicionado", "4 lugares"],
  "CAT-002": ["Ar-condicionado", "4 lugares", "Água gelada", "Carregador USB"],
  "CAT-003": ["Ar-condicionado", "4 lugares", "Água gelada", "Carregador USB", "Wi-Fi", "Película"],
  "CAT-004": ["Capacete fornecido", "1 lugar"],
};

const AtributosCategoria: React.FC = () => {
  const navigate = useNavigate();
  const [catId, setCatId] = useState("CAT-001");
  const [atributos, setAtributos] = useState(atributosPadrao);
  const [novoAtributo, setNovoAtributo] = useState("");
  const [saved, setSaved] = useState(false);

  const lista = atributos[catId] || [];

  const addAtributo = () => {
    if (!novoAtributo.trim()) return;
    setAtributos((p) => ({ ...p, [catId]: [...(p[catId] || []), novoAtributo.trim()] }));
    setNovoAtributo("");
  };

  const removeAtributo = (idx: number) => {
    setAtributos((p) => ({ ...p, [catId]: p[catId].filter((_, i) => i !== idx) }));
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
        <h1 className="text-2xl font-bold">Atributos da Categoria</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Configure os diferenciais e características exibidas no aplicativo para cada categoria.
        </p>
      </div>

      <div className="flex flex-col gap-1.5 max-w-xs">
        <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Categoria</label>
        <select
          value={catId}
          onChange={(e) => setCatId(e.target.value)}
          className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors"
        >
          {categoriasMock.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </div>

      <div className="flex flex-col gap-2 max-w-sm">
        {lista.map((a, idx) => (
          <div key={idx} className="flex items-center justify-between p-3 bg-neutral-900 border border-neutral-800 rounded-xl">
            <span className="text-sm text-white">{a}</span>
            <button onClick={() => removeAtributo(idx)} className="text-red-500 hover:text-red-400 transition-colors">
              <Trash2 size={14} />
            </button>
          </div>
        ))}

        <div className="flex gap-2 mt-2">
          <input
            value={novoAtributo}
            onChange={(e) => setNovoAtributo(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addAtributo()}
            placeholder="Novo atributo..."
            className="flex-1 bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF] transition-colors"
          />
          <button onClick={addAtributo} className="px-3 py-2 rounded-lg bg-neutral-700 text-white hover:bg-[#0055FF] transition-colors">
            <Plus size={16} />
          </button>
        </div>
      </div>

      {saved && (
        <div className="flex items-center gap-2 p-3 bg-emerald-900/30 border border-emerald-800/50 rounded-xl max-w-sm">
          <CheckCircle size={16} className="text-emerald-400" />
          <p className="text-emerald-300 text-sm">Atributos salvos!</p>
        </div>
      )}

      <button onClick={handleSave} className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-[#0055FF] text-white border border-[#0047DD] hover:bg-[#1A6BFF] transition-all">
        Salvar Atributos
      </button>
    </div>
  );
};

export default AtributosCategoria;
