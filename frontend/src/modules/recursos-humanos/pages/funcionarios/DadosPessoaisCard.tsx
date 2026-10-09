import React, { useRef, useState } from "react";
import { Camera, User, Loader2 } from "lucide-react";
import { SectionCard } from "../../components/shared";
import { FormState } from "./types";

const SEXO_OPCOES: { value: FormState["sexo"]; label: string }[] = [
  { value: "MASCULINO", label: "Masculino" }, { value: "FEMININO", label: "Feminino" }, { value: "OUTRO", label: "Outro" },
];
const ESTADO_CIVIL_OPCOES: { value: FormState["estadoCivil"]; label: string }[] = [
  { value: "SOLTEIRO", label: "Solteiro(a)" }, { value: "CASADO", label: "Casado(a)" }, { value: "DIVORCIADO", label: "Divorciado(a)" },
  { value: "VIUVO", label: "Viúvo(a)" }, { value: "UNIAO_ESTAVEL", label: "União Estável" },
];
const ESTADOS_UF = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500 disabled:opacity-60";
const labelCls = "text-xs uppercase tracking-[0.15em] text-neutral-400";
const fieldCls = "space-y-2.5";

function formatTelefone(raw: string): string {
  const digitos = raw.replace(/\D/g, "").slice(0, 11);
  if (digitos.length === 0) return "";
  if (digitos.length <= 2) return `(${digitos}`;
  return `(${digitos.slice(0, 2)})${digitos.slice(2)}`;
}

interface Props {
  form: FormState;
  setForm: (updater: (f: FormState) => FormState) => void;
  readOnly?: boolean;
}

const DadosPessoaisCard: React.FC<Props> = ({ form, setForm, readOnly }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [cepErro, setCepErro] = useState(false);

  const onFoto = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, foto: String(reader.result ?? "") }));
    reader.readAsDataURL(file);
  };

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setTelefoneField = (key: "telefone" | "celular" | "whatsapp", raw: string) => set(key, formatTelefone(raw));

  const buscarCep = async (cepDigitado: string) => {
    const digitos = cepDigitado.replace(/\D/g, "");
    if (digitos.length !== 8) return;
    setBuscandoCep(true);
    setCepErro(false);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digitos}/json/`);
      const data = await res.json();
      if (data.erro) { setCepErro(true); return; }
      setForm((f) => ({
        ...f,
        rua: data.logradouro || f.rua,
        bairro: data.bairro || f.bairro,
        cidade: data.localidade || f.cidade,
        estado: data.uf || f.estado,
      }));
    } catch {
      setCepErro(true);
    } finally {
      setBuscandoCep(false);
    }
  };

  return (
    <SectionCard title="Dados Pessoais" description="Identificação, contato e endereço do colaborador." accent="#3C82FF" secondary="#38BDF8" icon={<User size={16} />}>
      <div className="space-y-5">
        <div className="flex items-center gap-4">
          {form.foto ? (
            <img src={form.foto} alt="Foto" className="h-16 w-16 rounded-full object-cover" />
          ) : (
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-800 text-neutral-500"><User size={26} /></span>
          )}
          {!readOnly && (
            <>
              <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-700">
                <Camera size={14} /> {form.foto ? "Trocar Foto" : "Adicionar Foto"}
              </button>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFoto(e.target.files?.[0])} />
            </>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className={`sm:col-span-2 ${fieldCls}`}>
            <label className={labelCls}>Nome Completo *</label>
            <input disabled={readOnly} value={form.nome} onChange={(e) => set("nome", e.target.value)} className={inputCls} />
          </div>
          <div className={fieldCls}>
            <label className={labelCls}>CPF *</label>
            <input disabled={readOnly} value={form.cpf} onChange={(e) => set("cpf", e.target.value)} placeholder="000.000.000-00" className={inputCls} />
          </div>
          <div className={fieldCls}>
            <label className={labelCls}>RG</label>
            <input disabled={readOnly} value={form.rg} onChange={(e) => set("rg", e.target.value)} className={inputCls} />
          </div>
          <div className={fieldCls}>
            <label className={labelCls}>Data de Nascimento</label>
            <input disabled={readOnly} type="date" value={form.dataNascimento} onChange={(e) => set("dataNascimento", e.target.value)} className={inputCls} />
          </div>
          <div className={fieldCls}>
            <label className={labelCls}>Sexo</label>
            <select disabled={readOnly} value={form.sexo} onChange={(e) => set("sexo", e.target.value as FormState["sexo"])} className={inputCls}>
              <option value="">Selecione</option>
              {SEXO_OPCOES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div className={fieldCls}>
            <label className={labelCls}>Estado Civil</label>
            <select disabled={readOnly} value={form.estadoCivil} onChange={(e) => set("estadoCivil", e.target.value as FormState["estadoCivil"])} className={inputCls}>
              <option value="">Selecione</option>
              {ESTADO_CIVIL_OPCOES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </div>

        <div className="border-t border-neutral-800 pt-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Contato</p>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className={fieldCls}>
              <label className={labelCls}>Telefone *</label>
              <input disabled={readOnly} value={form.telefone} onChange={(e) => setTelefoneField("telefone", e.target.value)} placeholder="(17)988063384" className={inputCls} />
            </div>
            <div className={fieldCls}>
              <label className={labelCls}>Celular</label>
              <input disabled={readOnly} value={form.celular} onChange={(e) => setTelefoneField("celular", e.target.value)} placeholder="(17)988063384" className={inputCls} />
            </div>
            <div className={fieldCls}>
              <label className={labelCls}>WhatsApp</label>
              <input disabled={readOnly} value={form.whatsapp} onChange={(e) => setTelefoneField("whatsapp", e.target.value)} placeholder="(17)988063384" className={inputCls} />
            </div>
            <div className={fieldCls}>
              <label className={labelCls}>E-mail *</label>
              <input disabled={readOnly} type="email" value={form.email} onChange={(e) => set("email", e.target.value)} className={inputCls} />
            </div>
          </div>
        </div>

        <div className="border-t border-neutral-800 pt-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Endereço</p>
          <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
            <div className={fieldCls}>
              <label className={labelCls}>CEP</label>
              <div className="relative">
                <input
                  disabled={readOnly}
                  value={form.cep}
                  onChange={(e) => { set("cep", e.target.value); setCepErro(false); }}
                  onBlur={(e) => void buscarCep(e.target.value)}
                  placeholder="00000-000"
                  className={inputCls}
                />
                {buscandoCep && <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-neutral-500" />}
              </div>
              {cepErro && <p className="text-[11px] text-red-400">CEP não encontrado.</p>}
            </div>
            <div className={`sm:col-span-2 ${fieldCls}`}>
              <label className={labelCls}>Rua</label>
              <input disabled={readOnly} value={form.rua} onChange={(e) => set("rua", e.target.value)} className={inputCls} />
            </div>
            <div className={fieldCls}>
              <label className={labelCls}>Número</label>
              <input disabled={readOnly} value={form.numero} onChange={(e) => set("numero", e.target.value)} className={inputCls} />
            </div>
            <div className={`sm:col-span-2 ${fieldCls}`}>
              <label className={labelCls}>Complemento</label>
              <input disabled={readOnly} value={form.complemento} onChange={(e) => set("complemento", e.target.value)} className={inputCls} />
            </div>
            <div className={fieldCls}>
              <label className={labelCls}>Bairro</label>
              <input disabled={readOnly} value={form.bairro} onChange={(e) => set("bairro", e.target.value)} className={inputCls} />
            </div>
            <div className={`sm:col-span-2 ${fieldCls}`}>
              <label className={labelCls}>Cidade</label>
              <input disabled={readOnly} value={form.cidade} onChange={(e) => set("cidade", e.target.value)} className={inputCls} />
            </div>
            <div className={fieldCls}>
              <label className={labelCls}>Estado</label>
              <select disabled={readOnly} value={form.estado} onChange={(e) => set("estado", e.target.value)} className={inputCls}>
                <option value="">UF</option>
                {ESTADOS_UF.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
              </select>
            </div>
          </div>
        </div>
      </div>
    </SectionCard>
  );
};

export default DadosPessoaisCard;
