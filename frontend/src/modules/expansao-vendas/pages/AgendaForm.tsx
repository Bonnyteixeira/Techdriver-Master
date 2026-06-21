import React, { useState } from "react";
import { X } from "lucide-react";

const leadsOptions = [
  "Nenhum", "Carlos Eduardo Silva", "Mariana Costa", "Roberto Almeida",
  "Fernanda Lima", "Diego Nascimento",
];

interface AgendaFormProps {
  isOpen: boolean;
  onClose: () => void;
  evento?: Record<string, unknown>;
}

const AgendaForm: React.FC<AgendaFormProps> = ({ isOpen, onClose }) => {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    titulo: "", tipo: "Reunião", data: "", hora: "",
    duracao: "1h", local: "", lead: "Nenhum",
    participantes: "", observacoes: "",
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
          <h2 className="text-xl font-bold text-white">Novo Evento</h2>
          <button onClick={onClose} className="text-neutral-400 hover:text-white"><X size={20} /></button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className={labelClass}>Título *</label>
            <input className={inputClass} value={form.titulo} onChange={(e) => set("titulo", e.target.value)} placeholder="Título do evento" />
          </div>
          <div>
            <label className={labelClass}>Tipo</label>
            <select className={inputClass} value={form.tipo} onChange={(e) => set("tipo", e.target.value)}>
              <option>Reunião</option>
              <option>Apresentação</option>
              <option>Follow-up</option>
              <option>Assinatura de Contrato</option>
              <option>Visita</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Duração</label>
            <select className={inputClass} value={form.duracao} onChange={(e) => set("duracao", e.target.value)}>
              <option value="30min">30 minutos</option>
              <option value="1h">1 hora</option>
              <option value="1h30">1 hora 30 minutos</option>
              <option value="2h">2 horas</option>
              <option value="dia">Dia inteiro</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Data *</label>
            <input type="date" className={inputClass} value={form.data} onChange={(e) => set("data", e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Hora *</label>
            <input type="time" className={inputClass} value={form.hora} onChange={(e) => set("hora", e.target.value)} />
          </div>
          <div className="md:col-span-2">
            <label className={labelClass}>Local</label>
            <input className={inputClass} value={form.local} onChange={(e) => set("local", e.target.value)} placeholder="Endereço ou link da reunião" />
          </div>
          <div className="md:col-span-2">
            <label className={labelClass}>Lead Relacionado</label>
            <select className={inputClass} value={form.lead} onChange={(e) => set("lead", e.target.value)}>
              {leadsOptions.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className={labelClass}>Participantes</label>
            <textarea className={`${inputClass} resize-none`} rows={2} value={form.participantes} onChange={(e) => set("participantes", e.target.value)} placeholder="Nome dos participantes..." />
          </div>
          <div className="md:col-span-2">
            <label className={labelClass}>Observações</label>
            <textarea className={`${inputClass} resize-none`} rows={3} value={form.observacoes} onChange={(e) => set("observacoes", e.target.value)} placeholder="Observações adicionais..." />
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

export default AgendaForm;
