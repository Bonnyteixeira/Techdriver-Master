import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const categoriasMock = [
  { id: "CAT-001", nome: "TechDriver Econômico", tipo: "ECONÔMICO", ativo: true },
  { id: "CAT-002", nome: "TechDriver Executivo", tipo: "EXECUTIVO", ativo: true },
  { id: "CAT-003", nome: "TechDriver Premium", tipo: "PREMIUM", ativo: true },
  { id: "CAT-004", nome: "TechDriver Mototáxi", tipo: "MOTOTÁXI", ativo: true },
  { id: "CAT-005", nome: "TechDriver Entrega", tipo: "ENTREGA", ativo: false },
];

const AtivarDesativarCategoria: React.FC = () => {
  const navigate = useNavigate();
  const [categorias, setCategorias] = useState(categoriasMock);

  const toggle = (id: string) => {
    setCategorias((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ativo: !c.ativo } : c))
    );
  };

  return (
    <div className="p-6 space-y-6 text-white">
      <button onClick={() => navigate(-1)} className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm">
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold">Ativar / Desativar Categoria</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Categorias inativas ficam invisíveis no aplicativo e não aceitam novas corridas.
        </p>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 text-neutral-400 text-xs uppercase">
              <th className="px-5 py-3 text-left">Categoria</th>
              <th className="px-5 py-3 text-left">Tipo</th>
              <th className="px-5 py-3 text-left">Status</th>
              <th className="px-5 py-3 text-left">Ação</th>
            </tr>
          </thead>
          <tbody>
            {categorias.map((c) => (
              <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-5 py-3 text-white font-medium">{c.nome}</td>
                <td className="px-5 py-3 text-neutral-400 text-xs">{c.tipo}</td>
                <td className="px-5 py-3">
                  <span className={`px-2 py-0.5 rounded text-xs font-semibold ${c.ativo ? "bg-emerald-900/50 text-emerald-400" : "bg-neutral-700 text-neutral-400"}`}>
                    {c.ativo ? "ATIVO" : "INATIVO"}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <button
                    onClick={() => toggle(c.id)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${c.ativo ? "bg-[#0055FF]" : "bg-neutral-700"}`}
                  >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${c.ativo ? "translate-x-6" : "translate-x-1"}`} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AtivarDesativarCategoria;
