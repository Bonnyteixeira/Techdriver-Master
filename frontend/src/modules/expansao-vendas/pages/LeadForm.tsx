import React, { useState } from "react";
import { X } from "lucide-react";

const ufs = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

interface LeadFormProps {
  isOpen: boolean;
  onClose: () => void;
  lead?: Record<string, unknown>;
}

const LeadForm: React.FC<LeadFormProps> = ({ isOpen, onClose, lead }) => {
  const [saving, setSaving] = useState(false);
  const [possuiEmpresa, setPossuiEmpresa] = useState(false);
  const [form, setForm] = useState({
    nome: (lead?.nome as string) ?? "",
    cpf: "",
    rg: "",
    dataNascimento: "",
    telefone: "",
    whatsapp: "",
    email: (lead?.email as string) ?? "",
    cep: "",
    cidade: (lead?.cidade as string) ?? "",
    estado: (lead?.estado as string) ?? "",
    nomeEmpresa: "",
    experiencia: "",
    capital: "",
    cidadeInteresse: "",
    observacoes: "",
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
  const sectionClass = "text-sm font-semibold text-[#0055FF] mb-3 mt-5 pb-1 border-b border-neutral-700";

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-white">{lead ? "Editar Lead" : "Novo Lead"}</h2>
          <button onClick={onClose} className="text-neutral-400 hover:text-white">
            <X size={20} />
          </button>
        </div>

        <p className={sectionClass}>Dados Pessoais</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className={labelClass}>Nome Completo *</label>
            <input className={inputClass} value={form.nome} onChange={(e) => set("nome", e.target.value)} placeholder="Nome completo" />
          </div>
          <div>
            <label className={labelClass}>CPF</label>
            <input className={inputClass} value={form.cpf} onChange={(e) => set("cpf", e.target.value)} placeholder="000.000.000-00" />
          </div>
          <div>
            <label className={labelClass}>RG</label>
            <input className={inputClass} value={form.rg} onChange={(e) => set("rg", e.target.value)} placeholder="00.000.000-0" />
          </div>
          <div>
            <label className={labelClass}>Data de Nascimento</label>
            <input type="date" className={inputClass} value={form.dataNascimento} onChange={(e) => set("dataNascimento", e.target.value)} />
          </div>
        </div>

        <p className={sectionClass}>Contato</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Telefone *</label>
            <input className={inputClass} value={form.telefone} onChange={(e) => set("telefone", e.target.value)} placeholder="(00) 00000-0000" />
          </div>
          <div>
            <label className={labelClass}>WhatsApp</label>
            <input className={inputClass} value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} placeholder="(00) 00000-0000" />
          </div>
          <div className="md:col-span-2">
            <label className={labelClass}>E-mail *</label>
            <input type="email" className={inputClass} value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="email@exemplo.com" />
          </div>
        </div>

        <p className={sectionClass}>Endereço</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>CEP</label>
            <input className={inputClass} value={form.cep} onChange={(e) => set("cep", e.target.value)} placeholder="00000-000" />
          </div>
          <div>
            <label className={labelClass}>Cidade *</label>
            <input className={inputClass} value={form.cidade} onChange={(e) => set("cidade", e.target.value)} placeholder="Cidade" />
          </div>
          <div>
            <label className={labelClass}>Estado *</label>
            <select className={inputClass} value={form.estado} onChange={(e) => set("estado", e.target.value)}>
              <option value="">Selecione</option>
              {ufs.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
            </select>
          </div>
        </div>

        <p className={sectionClass}>Interesse</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className={labelClass}>Possui Empresa?</label>
            <div className="flex gap-6 mt-1">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="radio" checked={possuiEmpresa} onChange={() => setPossuiEmpresa(true)} className="accent-[#0055FF]" />
                Sim
              </label>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="radio" checked={!possuiEmpresa} onChange={() => setPossuiEmpresa(false)} className="accent-[#0055FF]" />
                Não
              </label>
            </div>
          </div>
          {possuiEmpresa && (
            <div className="md:col-span-2">
              <label className={labelClass}>Nome da Empresa</label>
              <input className={inputClass} value={form.nomeEmpresa} onChange={(e) => set("nomeEmpresa", e.target.value)} placeholder="Nome da empresa" />
            </div>
          )}
          <div className="md:col-span-2">
            <label className={labelClass}>Experiência em Mobilidade</label>
            <textarea className={`${inputClass} resize-none`} rows={2} value={form.experiencia} onChange={(e) => set("experiencia", e.target.value)} placeholder="Descreva a experiência..." />
          </div>
          <div>
            <label className={labelClass}>Capital Disponível</label>
            <select className={inputClass} value={form.capital} onChange={(e) => set("capital", e.target.value)}>
              <option value="">Selecione</option>
              <option value="ate50k">Até R$ 50.000</option>
              <option value="50k-100k">R$ 50.000 - R$ 100.000</option>
              <option value="100k-200k">R$ 100.000 - R$ 200.000</option>
              <option value="acima200k">Acima de R$ 200.000</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Cidade de Interesse</label>
            <input className={inputClass} value={form.cidadeInteresse} onChange={(e) => set("cidadeInteresse", e.target.value)} placeholder="Cidade desejada" />
          </div>
          <div className="md:col-span-2">
            <label className={labelClass}>Observações</label>
            <textarea className={`${inputClass} resize-none`} rows={3} value={form.observacoes} onChange={(e) => set("observacoes", e.target.value)} placeholder="Observações adicionais..." />
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button onClick={onClose} className="px-5 py-2 rounded-lg bg-neutral-800 text-neutral-300 hover:bg-neutral-700 text-sm font-semibold transition">
            Cancelar
          </button>
          <button onClick={handleSave} disabled={saving} className="px-5 py-2 rounded-lg bg-[#0055FF] text-white text-sm font-semibold hover:bg-[#1A6BFF] transition disabled:opacity-50">
            {saving ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default LeadForm;
