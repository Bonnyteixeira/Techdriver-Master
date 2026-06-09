import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle } from "lucide-react";

const categoriasMock = [
  { id: "CAT-001", nome: "TechDriver Econômico", valorInicial: "5.00", valorKm: "1.50", valorMin: "0.30", tarifaMin: "8.00" },
  { id: "CAT-002", nome: "TechDriver Executivo", valorInicial: "8.00", valorKm: "2.20", valorMin: "0.50", tarifaMin: "15.00" },
  { id: "CAT-003", nome: "TechDriver Premium", valorInicial: "12.00", valorKm: "3.50", valorMin: "0.70", tarifaMin: "25.00" },
  { id: "CAT-004", nome: "TechDriver Mototáxi", valorInicial: "3.00", valorKm: "1.20", valorMin: "0.20", tarifaMin: "5.00" },
  { id: "CAT-005", nome: "TechDriver Entrega", valorInicial: "4.00", valorKm: "1.80", valorMin: "0.25", tarifaMin: "7.00" },
];

type CatPreco = typeof categoriasMock[0];

const AtribuirPreco: React.FC = () => {
  const navigate = useNavigate();
  const [precos, setPrecos] = useState(categoriasMock);
  const [editando, setEditando] = useState<string | null>(null);
  const [temp, setTemp] = useState<Partial<CatPreco>>({});
  const [saved, setSaved] = useState(false);

  const handleEdit = (c: CatPreco) => {
    setEditando(c.id);
    setTemp({ ...c });
  };

  const handleSave = (id: string) => {
    setPrecos((p) => p.map((c) => (c.id === id ? { ...c, ...temp } : c)));
    setEditando(null);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="p-6 space-y-6 text-white">
      <button onClick={() => navigate(-1)} className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm">
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold">Atribuir Preço</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Configure a tarifação base de cada categoria. Valores em R$.
        </p>
      </div>

      {saved && (
        <div className="flex items-center gap-2 p-3 bg-emerald-900/30 border border-emerald-800/50 rounded-xl">
          <CheckCircle size={16} className="text-emerald-400" />
          <p className="text-emerald-300 text-sm">Preços atualizados com sucesso!</p>
        </div>
      )}

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 text-neutral-400 text-xs uppercase">
              <th className="px-5 py-3 text-left">Categoria</th>
              <th className="px-5 py-3 text-left">Valor Inicial</th>
              <th className="px-5 py-3 text-left">R$/km</th>
              <th className="px-5 py-3 text-left">R$/min</th>
              <th className="px-5 py-3 text-left">Tarifa Mín.</th>
              <th className="px-5 py-3 text-left">Ação</th>
            </tr>
          </thead>
          <tbody>
            {precos.map((c) => (
              <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-5 py-3 text-white font-medium">{c.nome}</td>
                {editando === c.id ? (
                  <>
                    {(["valorInicial", "valorKm", "valorMin", "tarifaMin"] as (keyof CatPreco)[]).map((field) => (
                      <td key={field} className="px-5 py-2">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={temp[field] ?? ""}
                          onChange={(e) => setTemp((p) => ({ ...p, [field]: e.target.value }))}
                          className="bg-neutral-800 border border-[#0055FF] rounded px-2 py-1 text-sm text-white w-20 focus:outline-none"
                        />
                      </td>
                    ))}
                    <td className="px-5 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleSave(c.id)} className="text-xs px-3 py-1 rounded bg-emerald-700 text-white hover:bg-emerald-600 transition-colors">Salvar</button>
                        <button onClick={() => setEditando(null)} className="text-xs px-3 py-1 rounded bg-neutral-700 text-neutral-300 hover:bg-neutral-600 transition-colors">Cancelar</button>
                      </div>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="px-5 py-3 text-neutral-300">R$ {c.valorInicial}</td>
                    <td className="px-5 py-3 text-neutral-300">R$ {c.valorKm}</td>
                    <td className="px-5 py-3 text-neutral-300">R$ {c.valorMin}</td>
                    <td className="px-5 py-3 text-neutral-300">R$ {c.tarifaMin}</td>
                    <td className="px-5 py-3">
                      <button onClick={() => handleEdit(c)} className="text-xs px-3 py-1 rounded bg-[#0055FF] text-white hover:bg-[#1A6BFF] transition-colors">
                        Editar
                      </button>
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AtribuirPreco;
