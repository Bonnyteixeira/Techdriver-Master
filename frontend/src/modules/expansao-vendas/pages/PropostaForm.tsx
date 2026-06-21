import React, { useState } from "react";
import { X } from "lucide-react";

const leadsOptions = [
  "Carlos Eduardo Silva", "Mariana Costa", "Roberto Almeida",
  "Fernanda Lima", "Diego Nascimento", "Ana Paula Ferreira",
];

const ufs = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

interface PropostaFormProps {
  isOpen: boolean;
  onClose: () => void;
  proposta?: Record<string, unknown>;
}

const PropostaForm: React.FC<PropostaFormProps> = ({ isOpen, onClose }) => {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    lead: "", cidade: "", estado: "", valorFranquia: "", taxaImplantacao: "",
    royalties: "", formaPagamento: "avista", parcelas: "", vigencia: "", observacoes: "",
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
          <h2 className="text-xl font-bold text-white">Nova Proposta</h2>
          <button onClick={onClose} className="text-neutral-400 hover:text-white"><X size={20} /></button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className={labelClass}>Lead *</label>
            <select className={inputClass} value={form.lead} onChange={(e) => set("lead", e.target.value)}>
              <option value="">Selecione o lead</option>
              {leadsOptions.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Cidade</label>
            <input className={inputClass} value={form.cidade} onChange={(e) => set("cidade", e.target.value)} placeholder="Cidade" />
          </div>
          <div>
            <label className={labelClass}>Estado</label>
            <select className={inputClass} value={form.estado} onChange={(e) => set("estado", e.target.value)}>
              <option value="">Selecione</option>
              {ufs.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Valor da Franquia (R$)</label>
            <input className={inputClass} value={form.valorFranquia} onChange={(e) => set("valorFranquia", e.target.value)} placeholder="150.000,00" />
          </div>
          <div>
            <label className={labelClass}>Taxa de Implantação (R$)</label>
            <input className={inputClass} value={form.taxaImplantacao} onChange={(e) => set("taxaImplantacao", e.target.value)} placeholder="20.000,00" />
          </div>
          <div>
            <label className={labelClass}>Percentual de Royalties (%)</label>
            <input className={inputClass} value={form.royalties} onChange={(e) => set("royalties", e.target.value)} placeholder="15" />
          </div>
          <div>
            <label className={labelClass}>Vigência da Proposta (dias)</label>
            <input className={inputClass} value={form.vigencia} onChange={(e) => set("vigencia", e.target.value)} placeholder="30" />
          </div>
          <div>
            <label className={labelClass}>Forma de Pagamento</label>
            <select className={inputClass} value={form.formaPagamento} onChange={(e) => set("formaPagamento", e.target.value)}>
              <option value="avista">À Vista</option>
              <option value="parcelado">Parcelado</option>
              <option value="financiado">Financiado</option>
            </select>
          </div>
          {form.formaPagamento === "parcelado" && (
            <div>
              <label className={labelClass}>Nº de Parcelas</label>
              <input type="number" className={inputClass} value={form.parcelas} onChange={(e) => set("parcelas", e.target.value)} placeholder="12" />
            </div>
          )}
          <div className="md:col-span-2">
            <label className={labelClass}>Observações</label>
            <textarea className={`${inputClass} resize-none`} rows={3} value={form.observacoes} onChange={(e) => set("observacoes", e.target.value)} placeholder="Observações..." />
          </div>

          <div className="md:col-span-2">
            <p className="text-xs text-neutral-400 mb-3 font-semibold uppercase tracking-wide">Upload de Arquivos</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {["Contrato PDF", "Apresentação", "Anexos"].map((label) => (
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

export default PropostaForm;
