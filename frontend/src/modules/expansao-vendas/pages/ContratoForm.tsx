import React, { useState } from "react";
import { X } from "lucide-react";

const leadsOptions = [
  "Carlos Eduardo Silva", "Mariana Costa", "Roberto Almeida",
  "Fernanda Lima", "Diego Nascimento",
];

interface ContratoFormProps {
  isOpen: boolean;
  onClose: () => void;
  contrato?: Record<string, unknown>;
}

const ContratoForm: React.FC<ContratoFormProps> = ({ isOpen, onClose }) => {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    lead: "", nomeFranquia: "", numeroContrato: "",
    dataAssinatura: "", dataInicio: "", dataVencimento: "",
    status: "Pendente", observacoes: "",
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
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-white">Novo Contrato</h2>
          <button onClick={onClose} className="text-neutral-400 hover:text-white"><X size={20} /></button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className={labelClass}>Lead / Franqueado *</label>
            <select className={inputClass} value={form.lead} onChange={(e) => set("lead", e.target.value)}>
              <option value="">Selecione o lead</option>
              {leadsOptions.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Nome da Franquia</label>
            <input className={inputClass} value={form.nomeFranquia} onChange={(e) => set("nomeFranquia", e.target.value)} placeholder="TechDriver — São Paulo Norte" />
          </div>
          <div>
            <label className={labelClass}>Número do Contrato</label>
            <input className={inputClass} value={form.numeroContrato} onChange={(e) => set("numeroContrato", e.target.value)} placeholder="CTR-2026-001" />
          </div>
          <div>
            <label className={labelClass}>Data de Assinatura</label>
            <input type="date" className={inputClass} value={form.dataAssinatura} onChange={(e) => set("dataAssinatura", e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Data de Início</label>
            <input type="date" className={inputClass} value={form.dataInicio} onChange={(e) => set("dataInicio", e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Data de Vencimento</label>
            <input type="date" className={inputClass} value={form.dataVencimento} onChange={(e) => set("dataVencimento", e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Status</label>
            <select className={inputClass} value={form.status} onChange={(e) => set("status", e.target.value)}>
              <option value="Pendente">Pendente</option>
              <option value="Assinado">Assinado</option>
              <option value="Cancelado">Cancelado</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className={labelClass}>Observações</label>
            <textarea className={`${inputClass} resize-none`} rows={3} value={form.observacoes} onChange={(e) => set("observacoes", e.target.value)} placeholder="Observações..." />
          </div>

          <div className="md:col-span-2">
            <p className="text-xs text-neutral-400 mb-3 font-semibold uppercase tracking-wide">Upload de Documentos</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {["Contrato Assinado", "Documentos Complementares"].map((label) => (
                <div key={label} className="border border-dashed border-neutral-600 rounded-lg p-3 text-center hover:border-[#0055FF] transition cursor-pointer">
                  <p className="text-xs text-neutral-400">{label}</p>
                  <input type="file" className="hidden" />
                  <p className="text-xs text-neutral-600 mt-1">Clique para selecionar</p>
                </div>
              ))}
            </div>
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

export default ContratoForm;
