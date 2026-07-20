import React from "react";
import { ShieldCheck } from "lucide-react";
import { Switch } from "../../../../components/ui/switch";
import { SectionCard, StatusAcessoBadge } from "../../components/shared";
import { FormState } from "./types";
import { PERFIS_ACESSO } from "../../../../services/recursos-humanos-mock.service";
import { StatusAcessoContabil } from "../../../../services/contabilidade-mock.service";

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500 disabled:opacity-60";
const labelCls = "text-xs uppercase tracking-[0.15em] text-neutral-400";
const fieldCls = "space-y-2.5";

interface Props {
  form: FormState;
  setForm: (updater: (f: FormState) => FormState) => void;
  statusAcessoAtual?: StatusAcessoContabil;
  readOnly?: boolean;
}

const AcessoSistemaCard: React.FC<Props> = ({ form, setForm, statusAcessoAtual, readOnly }) => {
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <SectionCard title="Acesso ao Sistema" description="Credenciais de login e perfil de acesso à plataforma.">
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950/60 px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-white">Possui acesso ao sistema?</p>
            <p className="text-xs text-neutral-500">Ao ativar, um usuário será criado automaticamente para o escritório.</p>
          </div>
          <div className="flex items-center gap-3">
            {statusAcessoAtual && form.possuiAcesso && <StatusAcessoBadge status={statusAcessoAtual} />}
            <Switch checked={form.possuiAcesso} onCheckedChange={(v) => set("possuiAcesso", v)} disabled={readOnly} />
          </div>
        </div>

        {form.possuiAcesso && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className={fieldCls}>
                <label className={labelCls}>E-mail de Acesso *</label>
                <input disabled={readOnly} type="email" value={form.emailAcesso} onChange={(e) => set("emailAcesso", e.target.value)} className={inputCls} />
              </div>
              <div className={fieldCls}>
                <label className={labelCls}>Login *</label>
                <input disabled={readOnly} value={form.login} onChange={(e) => set("login", e.target.value)} className={inputCls} />
              </div>
              <div className={fieldCls}>
                <label className={labelCls}>Perfil de Acesso *</label>
                <select disabled={readOnly} value={form.perfilAcesso} onChange={(e) => set("perfilAcesso", e.target.value)} className={inputCls}>
                  <option value="">Selecione</option>
                  {PERFIS_ACESSO.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                  <option value="CONTADOR">Contador</option>
                  <option value="ANALISTA_CONTABIL">Analista Contábil</option>
                  <option value="AUXILIAR_CONTABIL">Auxiliar Contábil</option>
                </select>
              </div>
            </div>

            {!readOnly && (
              <div className="rounded-lg border border-neutral-800 bg-neutral-950/60 p-3.5">
                <p className={`${labelCls} mb-2`}>Senha</p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <label className="flex items-center gap-2 text-sm text-neutral-300">
                    <input type="radio" name="senhaModo" checked={form.senhaModo === "AUTO"} onChange={() => set("senhaModo", "AUTO")} className="accent-[#0055FF]" />
                    Gerar Senha Automática
                  </label>
                  <label className="flex items-center gap-2 text-sm text-neutral-300">
                    <input type="radio" name="senhaModo" checked={form.senhaModo === "MANUAL"} onChange={() => set("senhaModo", "MANUAL")} className="accent-[#0055FF]" />
                    Definir Senha Manualmente
                  </label>
                </div>
                {form.senhaModo === "MANUAL" && (
                  <input type="password" value={form.senhaManual} onChange={(e) => set("senhaManual", e.target.value)} placeholder="Senha temporária" className={`${inputCls} mt-2.5`} />
                )}
              </div>
            )}

            <div className="flex items-start gap-2.5 rounded-lg border border-blue-800/40 bg-blue-500/10 px-3.5 py-3 text-xs text-blue-200">
              <ShieldCheck size={16} className="mt-0.5 shrink-0" />
              <p>Ao salvar, as credenciais serão enviadas por e-mail para o escritório e a troca de senha será obrigatória no primeiro login.</p>
            </div>
          </>
        )}
      </div>
    </SectionCard>
  );
};

export default AcessoSistemaCard;
