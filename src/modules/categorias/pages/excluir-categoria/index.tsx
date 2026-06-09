import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Trash2, AlertTriangle, CheckCircle } from "lucide-react";

const categoriasMock = [
  { id: "CAT-001", nome: "TechDriver Econômico", tipo: "ECONÔMICO", ativo: true, motoristasVinculados: 142 },
  { id: "CAT-002", nome: "TechDriver Executivo", tipo: "EXECUTIVO", ativo: true, motoristasVinculados: 58 },
  { id: "CAT-003", nome: "TechDriver Premium", tipo: "PREMIUM", ativo: true, motoristasVinculados: 23 },
  { id: "CAT-004", nome: "TechDriver Mototáxi", tipo: "MOTOTÁXI", ativo: true, motoristasVinculados: 0 },
  { id: "CAT-005", nome: "TechDriver Entrega", tipo: "ENTREGA", ativo: false, motoristasVinculados: 0 },
];

const ExcluirCategoria: React.FC = () => {
  const navigate = useNavigate();
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [excluida, setExcluida] = useState<string | null>(null);

  const handleExcluir = (id: string) => {
    setExcluida(id);
    setConfirmando(null);
    setTimeout(() => { setExcluida(null); navigate("/categorias"); }, 2000);
  };

  if (excluida) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <CheckCircle size={52} className="text-emerald-400" />
        <h2 className="text-2xl font-bold text-white">Categoria removida!</h2>
        <p className="text-neutral-400 text-sm">A exclusão foi registrada logicamente (soft delete).</p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 text-white">
      <button onClick={() => navigate(-1)} className="px-4 py-2 bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 transition-all flex items-center gap-2 text-sm">
        <ArrowLeft size={16} /> Voltar
      </button>

      <div>
        <h1 className="text-2xl font-bold">Excluir Categoria</h1>
        <p className="text-neutral-400 text-sm mt-1">
          Dados não são removidos fisicamente — exclusão lógica (soft delete) conforme RN-035.
        </p>
      </div>

      <div className="flex items-center gap-3 p-4 bg-amber-900/20 border border-amber-800/50 rounded-xl">
        <AlertTriangle size={18} className="text-amber-400 shrink-0" />
        <p className="text-amber-300 text-xs">
          Categorias com motoristas vinculados não podem ser excluídas. Desvincule os motoristas primeiro.
        </p>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 text-neutral-400 text-xs uppercase">
              <th className="px-5 py-3 text-left">Nome</th>
              <th className="px-5 py-3 text-left">Tipo</th>
              <th className="px-5 py-3 text-left">Motoristas</th>
              <th className="px-5 py-3 text-left">Status</th>
              <th className="px-5 py-3 text-left">Ação</th>
            </tr>
          </thead>
          <tbody>
            {categoriasMock.map((c) => (
              <tr key={c.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-5 py-3 text-white font-medium">{c.nome}</td>
                <td className="px-5 py-3 text-neutral-400 text-xs">{c.tipo}</td>
                <td className="px-5 py-3">
                  <span className={`text-sm font-semibold ${c.motoristasVinculados > 0 ? "text-amber-400" : "text-neutral-400"}`}>
                    {c.motoristasVinculados}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <span className={`px-2 py-0.5 rounded text-xs font-semibold ${c.ativo ? "bg-emerald-900/50 text-emerald-400" : "bg-neutral-700 text-neutral-400"}`}>
                    {c.ativo ? "ATIVO" : "INATIVO"}
                  </span>
                </td>
                <td className="px-5 py-3">
                  {c.motoristasVinculados > 0 ? (
                    <span className="text-xs text-neutral-600">Bloqueada</span>
                  ) : confirmando === c.id ? (
                    <div className="flex gap-2">
                      <button onClick={() => handleExcluir(c.id)} className="text-xs px-3 py-1 rounded bg-red-700 text-white hover:bg-red-600 transition-colors">
                        Confirmar
                      </button>
                      <button onClick={() => setConfirmando(null)} className="text-xs px-3 py-1 rounded bg-neutral-700 text-neutral-300 hover:bg-neutral-600 transition-colors">
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => setConfirmando(c.id)} className="flex items-center gap-1 text-xs px-3 py-1.5 rounded bg-red-900/40 text-red-400 border border-red-800 hover:bg-red-900/70 transition-colors">
                      <Trash2 size={12} /> Excluir
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ExcluirCategoria;
