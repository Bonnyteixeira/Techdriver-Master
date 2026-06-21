import React, { useState } from "react";
import { X } from "lucide-react";

interface CheckItem {
  id: string;
  label: string;
  checked: boolean;
}

const initialChecklist: Record<string, CheckItem[]> = {
  "Jurídico": [
    { id: "j1", label: "Contrato Assinado", checked: false },
    { id: "j2", label: "Documentação Validada", checked: false },
  ],
  "Operacional": [
    { id: "o1", label: "Painel Liberado", checked: false },
    { id: "o2", label: "Aplicativos Configurados", checked: false },
    { id: "o3", label: "Gateway de Pagamento Configurado", checked: false },
    { id: "o4", label: "Usuário Master Criado", checked: false },
  ],
  "Treinamento": [
    { id: "t1", label: "Treinamento Operacional Realizado", checked: false },
    { id: "t2", label: "Material de Treinamento Entregue", checked: false },
  ],
  "Marketing": [
    { id: "m1", label: "Campanha Inicial Configurada", checked: false },
    { id: "m2", label: "Material de Divulgação Entregue", checked: false },
  ],
};

interface ImplantacaoFormProps {
  isOpen: boolean;
  onClose: () => void;
  franquia?: { nome?: string; cidade?: string };
}

const ImplantacaoForm: React.FC<ImplantacaoFormProps> = ({ isOpen, onClose, franquia }) => {
  const [saving, setSaving] = useState(false);
  const [checklist, setChecklist] = useState(initialChecklist);
  const [statusImplantacao, setStatusImplantacao] = useState("Em Andamento");
  const [observacoes, setObservacoes] = useState("");

  const allItems = Object.values(checklist).flat();
  const checkedCount = allItems.filter((i) => i.checked).length;
  const total = allItems.length;
  const pct = Math.round((checkedCount / total) * 100);

  const toggleItem = (secao: string, id: string) => {
    setChecklist((prev) => ({
      ...prev,
      [secao]: prev[secao].map((item) => item.id === id ? { ...item, checked: !item.checked } : item),
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    await new Promise((r) => setTimeout(r, 1000));
    setSaving(false);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-bold text-white">Checklist de Implantação</h2>
            {franquia?.nome && <p className="text-sm text-neutral-400 mt-0.5">{franquia.nome} — {franquia.cidade}</p>}
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-white"><X size={20} /></button>
        </div>

        <div className="mb-4">
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm text-neutral-400">Progresso Geral</span>
            <span className="text-sm font-bold text-white">{pct}%</span>
          </div>
          <div className="w-full bg-neutral-800 rounded-full h-3">
            <div
              className="bg-[#0055FF] h-3 rounded-full transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-xs text-neutral-500 mt-1">{checkedCount} de {total} itens concluídos</p>
        </div>

        {Object.entries(checklist).map(([secao, items]) => (
          <div key={secao} className="mb-5">
            <p className="text-sm font-semibold text-[#0055FF] mb-2 pb-1 border-b border-neutral-800">{secao}</p>
            <div className="flex flex-col gap-2">
              {items.map((item) => (
                <label key={item.id} className="flex items-center gap-3 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={() => toggleItem(secao, item.id)}
                    className="w-4 h-4 accent-[#0055FF] rounded"
                  />
                  <span className={`text-sm transition ${item.checked ? "line-through text-neutral-500" : "text-neutral-200 group-hover:text-white"}`}>
                    {item.label}
                  </span>
                </label>
              ))}
            </div>
          </div>
        ))}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
          <div>
            <label className="block text-xs text-neutral-400 mb-1">Status</label>
            <select
              className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#0055FF]"
              value={statusImplantacao}
              onChange={(e) => setStatusImplantacao(e.target.value)}
            >
              <option value="Em Andamento">Em Andamento</option>
              <option value="Concluído">Concluído</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs text-neutral-400 mb-1">Observações</label>
            <textarea
              className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#0055FF] resize-none"
              rows={3}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Observações sobre a implantação..."
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button onClick={onClose} className="px-5 py-2 rounded-lg bg-neutral-800 text-neutral-300 hover:bg-neutral-700 text-sm font-semibold transition">Cancelar</button>
          <button onClick={handleSave} disabled={saving} className="px-5 py-2 rounded-lg bg-[#0055FF] text-white text-sm font-semibold hover:bg-[#1A6BFF] transition disabled:opacity-50">
            {saving ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ImplantacaoForm;
