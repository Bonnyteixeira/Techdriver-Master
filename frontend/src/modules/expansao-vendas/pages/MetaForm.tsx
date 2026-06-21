import React, { useState } from "react";
import { X } from "lucide-react";

interface MetaFormProps {
  isOpen: boolean;
  onClose: () => void;
  meta?: Record<string, unknown>;
}

const MetaForm: React.FC<MetaFormProps> = ({ isOpen, onClose }) => {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    tipo: "Franquias Vendidas", objetivo: "", receitaPrevista: "",
    dataInicial: "", dataFinal: "", observacoes: "",
  });

  const set = (field: string, value: string) => setForm((p) => ({ ...p, [field]: value }));

  const handleSave = async () => {
    setSaving(true);
    await new Promise((r) => setTimeout(r, 1000));
    setSaving(false);
    onClose();
  };

  if (!isOpen) return null;

  const inputClass = "w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#0055FF]";
  const labelClass = "block text-xs text-neutral-400 mb-1";

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6 w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-white">Nova Meta</h2>
          <button onClick={onClose} className="text-neutral-400 hover:text-white"><X size={20} /></button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className={labelClass}>Tipo da Meta *</label>
            <select className={inputClass} value={form.tipo} onChange={(e) => set("tipo", e.target.value)}>
              <option value="Franquias Vendidas">Franquias Vendidas</option>
              <option value="Receita Mensal">Receita Mensal</option>
              <option value="Leads Qualificados">Leads Qualificados</option>
              <option value="Contratos Assinados">Contratos Assinados</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Quantidade Objetivo *</label>
            <input type="number" className={inputClass} value={form.objetivo} onChange={(e) => set("objetivo", e.target.value)} placeholder="12" />
          </div>
          {form.tipo === "Receita Mensal" && (
            <div>
              <label className={labelClass}>Receita Prevista (R$)</label>
              <input className={inputClass} value={form.receitaPrevista} onChange={(e) => set("receitaPrevista", e.target.value)} placeholder="500.000,00" />
            </div>
          )}
          <div>
            <label className={labelClass}>Data Inicial *</label>
            <input type="date" className={inputClass} value={form.dataInicial} onChange={(e) => set("dataInicial", e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Data Final *</label>
            <input type="date" className={inputClass} value={form.dataFinal} onChange={(e) => set("dataFinal", e.target.value)} />
          </div>
          <div className="md:col-span-2">
            <label className={labelClass}>Observações</label>
            <textarea className={`${inputClass} resize-none`} rows={3} value={form.observacoes} onChange={(e) => set("observacoes", e.target.value)} placeholder="Observações sobre a meta..." />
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

export default MetaForm;
