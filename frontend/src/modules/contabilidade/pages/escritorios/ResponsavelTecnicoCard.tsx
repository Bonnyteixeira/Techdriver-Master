import React from "react";
import { SectionCard, formatTelefone } from "../../components/shared";
import { FormState } from "./types";

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500 disabled:opacity-60";
const labelCls = "text-xs uppercase tracking-[0.15em] text-neutral-400";
const fieldCls = "space-y-2.5";

interface Props {
  form: FormState;
  setForm: (updater: (f: FormState) => FormState) => void;
  readOnly?: boolean;
}

const ResponsavelTecnicoCard: React.FC<Props> = ({ form, setForm, readOnly }) => {
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setTelefoneField = (key: "responsavelTelefone" | "responsavelWhatsapp", raw: string) => set(key, formatTelefone(raw));

  return (
    <SectionCard title="Responsável Técnico" description="Contador responsável tecnicamente pelo escritório.">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className={`sm:col-span-2 ${fieldCls}`}>
          <label className={labelCls}>Nome Completo *</label>
          <input disabled={readOnly} value={form.responsavelNome} onChange={(e) => set("responsavelNome", e.target.value)} className={inputCls} />
        </div>
        <div className={fieldCls}>
          <label className={labelCls}>CPF *</label>
          <input disabled={readOnly} value={form.responsavelCpf} onChange={(e) => set("responsavelCpf", e.target.value)} placeholder="000.000.000-00" className={inputCls} />
        </div>
        <div className={fieldCls}>
          <label className={labelCls}>CRC *</label>
          <input disabled={readOnly} value={form.responsavelCrc} onChange={(e) => set("responsavelCrc", e.target.value)} placeholder="CRC-SP 000000/O-0" className={inputCls} />
        </div>
        <div className={fieldCls}>
          <label className={labelCls}>Telefone *</label>
          <input disabled={readOnly} value={form.responsavelTelefone} onChange={(e) => setTelefoneField("responsavelTelefone", e.target.value)} placeholder="(17) 98888-8888" className={inputCls} />
        </div>
        <div className={fieldCls}>
          <label className={labelCls}>WhatsApp *</label>
          <input disabled={readOnly} value={form.responsavelWhatsapp} onChange={(e) => setTelefoneField("responsavelWhatsapp", e.target.value)} placeholder="(17) 98888-8888" className={inputCls} />
        </div>
        <div className={fieldCls}>
          <label className={labelCls}>E-mail *</label>
          <input disabled={readOnly} type="email" value={form.responsavelEmail} onChange={(e) => set("responsavelEmail", e.target.value)} className={inputCls} />
        </div>
      </div>
    </SectionCard>
  );
};

export default ResponsavelTecnicoCard;
