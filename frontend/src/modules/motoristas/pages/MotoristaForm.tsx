import React, { useState } from "react";
import { CnhCategoria, MotoristaStatus } from "../../../services/motoristas.service";
import { SectionCard } from "../components/shared";

export interface MotoristaFormValues {
  name: string;
  cpf: string;
  rg: string;
  cnhNumber: string;
  cnhCategory: CnhCategoria | "";
  birthDate: string;
  sexo: string;
  estadoCivil: string;
  phone: string;
  whatsapp: string;
  email: string;
  zipCode: string;
  address: string;
  numero: string;
  complemento: string;
  bairro: string;
  city: string;
  state: string;
  login: string;
  senha: string;
  confirmarSenha: string;
  categorias: { moto: boolean; economico: boolean; executivo: boolean; suv: boolean; taxi: boolean };
  status: MotoristaStatus;
}

export const DEFAULT_MOTORISTA_FORM: MotoristaFormValues = {
  name: "", cpf: "", rg: "", cnhNumber: "", cnhCategory: "", birthDate: "", sexo: "", estadoCivil: "",
  phone: "", whatsapp: "", email: "",
  zipCode: "", address: "", numero: "", complemento: "", bairro: "", city: "", state: "",
  login: "", senha: "", confirmarSenha: "",
  categorias: { moto: false, economico: true, executivo: false, suv: false, taxi: false },
  status: "PENDENTE",
};

const ESTADOS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500";
const labelCls = "block text-xs uppercase tracking-[0.15em] text-neutral-400 mb-1.5";

const Field: React.FC<{ label: string; children: React.ReactNode; error?: string; className?: string }> = ({ label, children, error, className }) => (
  <div className={`space-y-0 ${className ?? ""}`}>
    <label className={labelCls}>{label}</label>
    {children}
    {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
  </div>
);

export interface MotoristaFormProps {
  initialValue?: Partial<MotoristaFormValues>;
  onSubmit: (values: MotoristaFormValues) => Promise<void>;
  onCancel: () => void;
  submitLabel: string;
  isEdit?: boolean;
}

const MotoristaForm: React.FC<MotoristaFormProps> = ({ initialValue, onSubmit, onCancel, submitLabel, isEdit }) => {
  const [form, setForm] = useState<MotoristaFormValues>({ ...DEFAULT_MOTORISTA_FORM, ...initialValue });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);

  const handleChange = <K extends keyof MotoristaFormValues>(field: K, value: MotoristaFormValues[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined as unknown as string }));
  };

  const formatCPF = (value: string) => {
    const d = value.replace(/\D/g, "").slice(0, 11);
    return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  };

  const formatTelefone = (value: string) => {
    const d = value.replace(/\D/g, "").slice(0, 11);
    return d.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{4,5})(\d{4})$/, "$1-$2");
  };

  const handleCEP = async (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 8);
    const formatted = digits.replace(/^(\d{5})(\d)/, "$1-$2");
    handleChange("zipCode", formatted);
    if (digits.length !== 8) return;
    setCepLoading(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await res.json();
      if (!data.erro) {
        setForm((prev) => ({ ...prev, address: data.logradouro || prev.address, bairro: data.bairro || prev.bairro, city: data.localidade || prev.city, state: data.uf || prev.state }));
      }
    } catch {
      /* preenchimento manual */
    } finally {
      setCepLoading(false);
    }
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = "Nome completo é obrigatório";
    if (form.cpf.replace(/\D/g, "").length !== 11) next.cpf = "CPF inválido";
    if (!form.email.trim()) next.email = "E-mail é obrigatório";
    if (!isEdit) {
      if (!form.senha) next.senha = "Senha é obrigatória";
      else if (form.senha !== form.confirmarSenha) next.confirmarSenha = "As senhas não coincidem";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    await onSubmit(form);
    setLoading(false);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* CARD 01 — DADOS PESSOAIS */}
      <SectionCard title="Dados Pessoais">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Field label="Nome Completo" error={errors.name} className="xl:col-span-2">
            <input value={form.name} onChange={(e) => handleChange("name", e.target.value)} className={inputCls} placeholder="Nome completo do motorista" />
          </Field>
          <Field label="CPF" error={errors.cpf}>
            <input value={form.cpf} onChange={(e) => handleChange("cpf", formatCPF(e.target.value))} className={inputCls} placeholder="000.000.000-00" />
          </Field>
          <Field label="RG">
            <input value={form.rg} onChange={(e) => handleChange("rg", e.target.value)} className={inputCls} />
          </Field>
          <Field label="CNH">
            <input value={form.cnhNumber} onChange={(e) => handleChange("cnhNumber", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Categoria CNH">
            <select value={form.cnhCategory} onChange={(e) => handleChange("cnhCategory", e.target.value as CnhCategoria)} className={inputCls}>
              <option value="">Selecione</option>
              {(["A", "B", "AB", "C", "D", "E"] as CnhCategoria[]).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Data de Nascimento">
            <input type="date" value={form.birthDate} onChange={(e) => handleChange("birthDate", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Sexo">
            <select value={form.sexo} onChange={(e) => handleChange("sexo", e.target.value)} className={inputCls}>
              <option value="">Selecione</option>
              <option value="Masculino">Masculino</option>
              <option value="Feminino">Feminino</option>
              <option value="Outro">Outro</option>
            </select>
          </Field>
          <Field label="Estado Civil">
            <select value={form.estadoCivil} onChange={(e) => handleChange("estadoCivil", e.target.value)} className={inputCls}>
              <option value="">Selecione</option>
              <option value="Solteiro(a)">Solteiro(a)</option>
              <option value="Casado(a)">Casado(a)</option>
              <option value="Divorciado(a)">Divorciado(a)</option>
              <option value="Viúvo(a)">Viúvo(a)</option>
            </select>
          </Field>
        </div>
      </SectionCard>

      {/* CARD 02 — CONTATO */}
      <SectionCard title="Contato">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Telefone">
            <input value={form.phone} onChange={(e) => handleChange("phone", formatTelefone(e.target.value))} className={inputCls} placeholder="(17) 98806-3384" />
          </Field>
          <Field label="WhatsApp">
            <input value={form.whatsapp} onChange={(e) => handleChange("whatsapp", formatTelefone(e.target.value))} className={inputCls} placeholder="(17) 98806-3384" />
          </Field>
          <Field label="E-mail" error={errors.email}>
            <input type="email" value={form.email} onChange={(e) => handleChange("email", e.target.value)} className={inputCls} placeholder="motorista@email.com" />
          </Field>
        </div>
      </SectionCard>

      {/* CARD 03 — ENDEREÇO */}
      <SectionCard title="Endereço" description="Busca automática por CEP.">
        <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-4">
          <Field label={cepLoading ? "CEP (buscando...)" : "CEP"}>
            <input value={form.zipCode} onChange={(e) => void handleCEP(e.target.value)} className={inputCls} placeholder="00000-000" />
          </Field>
          <Field label="Rua" className="xl:col-span-2">
            <input value={form.address} onChange={(e) => handleChange("address", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Número">
            <input value={form.numero} onChange={(e) => handleChange("numero", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Complemento">
            <input value={form.complemento} onChange={(e) => handleChange("complemento", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Bairro">
            <input value={form.bairro} onChange={(e) => handleChange("bairro", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Cidade">
            <input value={form.city} onChange={(e) => handleChange("city", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Estado">
            <select value={form.state} onChange={(e) => handleChange("state", e.target.value)} className={inputCls}>
              <option value="">UF</option>
              {ESTADOS.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
            </select>
          </Field>
        </div>
      </SectionCard>

      {/* CARD 04 — CREDENCIAIS */}
      {!isEdit && (
        <SectionCard title="Credenciais" description="Acesso do motorista ao aplicativo.">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Login">
              <input value={form.login} onChange={(e) => handleChange("login", e.target.value)} className={inputCls} placeholder="usuario.motorista" />
            </Field>
            <Field label="Senha" error={errors.senha}>
              <input type="password" value={form.senha} onChange={(e) => handleChange("senha", e.target.value)} className={inputCls} placeholder="••••••••" />
            </Field>
            <Field label="Confirmar Senha" error={errors.confirmarSenha}>
              <input type="password" value={form.confirmarSenha} onChange={(e) => handleChange("confirmarSenha", e.target.value)} className={inputCls} placeholder="••••••••" />
            </Field>
          </div>
        </SectionCard>
      )}

      {/* CARD 05 — CATEGORIAS */}
      <SectionCard title="Categorias" description="Categorias que este motorista está habilitado a operar.">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {([
            { key: "moto", label: "Moto" },
            { key: "economico", label: "Econômico" },
            { key: "executivo", label: "Executivo" },
            { key: "suv", label: "SUV" },
            { key: "taxi", label: "Táxi" },
          ] as { key: keyof MotoristaFormValues["categorias"]; label: string }[]).map((cat) => (
            <label key={cat.key} className="flex items-center gap-2.5 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
              <input
                type="checkbox"
                checked={form.categorias[cat.key]}
                onChange={(e) => handleChange("categorias", { ...form.categorias, [cat.key]: e.target.checked })}
                className="h-4 w-4 rounded border-neutral-700 bg-neutral-800"
              />
              {cat.label}
            </label>
          ))}
        </div>
      </SectionCard>

      {/* CARD 06 — STATUS */}
      <SectionCard title="Status" helpKey="motoristas.status">
        <div className="flex flex-wrap gap-3">
          {(["ATIVO", "INATIVO", "PENDENTE"] as MotoristaStatus[]).map((s) => (
            <label key={s} className={`flex flex-1 min-w-[140px] cursor-pointer items-center gap-2 rounded-xl border px-4 py-2.5 text-sm transition ${form.status === s ? "border-blue-500 bg-blue-500/10 text-white" : "border-neutral-700 bg-neutral-950 text-neutral-300"}`}>
              <input type="radio" name="status" checked={form.status === s} onChange={() => handleChange("status", s)} className="h-4 w-4 border-neutral-700 bg-neutral-800 text-blue-500" />
              {s === "ATIVO" ? "Ativo" : s === "INATIVO" ? "Inativo" : "Pendente"}
            </label>
          ))}
        </div>
      </SectionCard>

      {/* RODAPÉ */}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancel} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2.5 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">
          Cancelar
        </button>
        <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">
          {loading ? "Salvando..." : submitLabel}
        </button>
      </div>
    </form>
  );
};

export default MotoristaForm;
