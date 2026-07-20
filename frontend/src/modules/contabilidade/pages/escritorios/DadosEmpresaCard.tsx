import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import { SectionCard, formatTelefone } from "../../components/shared";
import { FormState } from "./types";

const ESTADOS_UF = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500 disabled:opacity-60";
const labelCls = "text-xs uppercase tracking-[0.15em] text-neutral-400";
const fieldCls = "space-y-2.5";

interface Props {
  form: FormState;
  setForm: (updater: (f: FormState) => FormState) => void;
  readOnly?: boolean;
}

const DadosEmpresaCard: React.FC<Props> = ({ form, setForm, readOnly }) => {
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [cepErro, setCepErro] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setTelefoneField = (key: "telefoneComercial" | "whatsapp", raw: string) => set(key, formatTelefone(raw));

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
        logradouro: data.logradouro || f.logradouro,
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
    <SectionCard title="Dados da Empresa" description="Identificação, contato e endereço do escritório contábil.">
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <div className={fieldCls}>
            <label className={labelCls}>Razão Social *</label>
            <input disabled={readOnly} value={form.razaoSocial} onChange={(e) => set("razaoSocial", e.target.value)} className={inputCls} />
          </div>
          <div className={fieldCls}>
            <label className={labelCls}>Nome Fantasia *</label>
            <input disabled={readOnly} value={form.nomeFantasia} onChange={(e) => set("nomeFantasia", e.target.value)} className={inputCls} />
          </div>
          <div className={fieldCls}>
            <label className={labelCls}>CNPJ *</label>
            <input disabled={readOnly} value={form.cnpj} onChange={(e) => set("cnpj", e.target.value)} placeholder="00.000.000/0000-00" className={inputCls} />
          </div>
          <div className={fieldCls}>
            <label className={labelCls}>Inscrição Estadual</label>
            <input disabled={readOnly} value={form.inscricaoEstadual} onChange={(e) => set("inscricaoEstadual", e.target.value)} className={inputCls} />
          </div>
          <div className={fieldCls}>
            <label className={labelCls}>Inscrição Municipal</label>
            <input disabled={readOnly} value={form.inscricaoMunicipal} onChange={(e) => set("inscricaoMunicipal", e.target.value)} className={inputCls} />
          </div>
          <div className={fieldCls}>
            <label className={labelCls}>Data de Fundação</label>
            <input disabled={readOnly} type="date" value={form.dataFundacao} onChange={(e) => set("dataFundacao", e.target.value)} className={inputCls} />
          </div>
        </div>

        <div className="border-t border-neutral-800 pt-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Contato</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className={fieldCls}>
              <label className={labelCls}>Telefone Comercial *</label>
              <input disabled={readOnly} value={form.telefoneComercial} onChange={(e) => setTelefoneField("telefoneComercial", e.target.value)} placeholder="(17) 3333-3333" className={inputCls} />
            </div>
            <div className={fieldCls}>
              <label className={labelCls}>WhatsApp *</label>
              <input disabled={readOnly} value={form.whatsapp} onChange={(e) => setTelefoneField("whatsapp", e.target.value)} placeholder="(17) 98888-8888" className={inputCls} />
            </div>
            <div className={fieldCls}>
              <label className={labelCls}>E-mail Principal *</label>
              <input disabled={readOnly} type="email" value={form.emailPrincipal} onChange={(e) => set("emailPrincipal", e.target.value)} className={inputCls} />
            </div>
          </div>
        </div>

        <div className="border-t border-neutral-800 pt-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Endereço</p>
          <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
            <div className={fieldCls}>
              <label className={labelCls}>CEP *</label>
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
              <label className={labelCls}>Logradouro *</label>
              <input disabled={readOnly} value={form.logradouro} onChange={(e) => set("logradouro", e.target.value)} className={inputCls} />
            </div>
            <div className={fieldCls}>
              <label className={labelCls}>Número *</label>
              <input disabled={readOnly} value={form.numero} onChange={(e) => set("numero", e.target.value)} className={inputCls} />
            </div>
            <div className={`sm:col-span-2 ${fieldCls}`}>
              <label className={labelCls}>Complemento</label>
              <input disabled={readOnly} value={form.complemento} onChange={(e) => set("complemento", e.target.value)} className={inputCls} />
            </div>
            <div className={fieldCls}>
              <label className={labelCls}>Bairro *</label>
              <input disabled={readOnly} value={form.bairro} onChange={(e) => set("bairro", e.target.value)} className={inputCls} />
            </div>
            <div className={`sm:col-span-2 ${fieldCls}`}>
              <label className={labelCls}>Cidade *</label>
              <input disabled={readOnly} value={form.cidade} onChange={(e) => set("cidade", e.target.value)} className={inputCls} />
            </div>
            <div className={fieldCls}>
              <label className={labelCls}>Estado *</label>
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

export default DadosEmpresaCard;
