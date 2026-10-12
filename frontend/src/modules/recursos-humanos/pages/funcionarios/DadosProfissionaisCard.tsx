import React from "react";
import { Building2 } from "lucide-react";
import { SectionCard } from "../../components/shared";
import GlobalHelp from "../../../../components/help/GlobalHelp";
import { FormState } from "./types";
import { Departamento, Funcao, Funcionario, TipoVinculo, StatusFuncionario } from "../../../../services/recursos-humanos-mock.service";

const TIPO_VINCULO_OPCOES: { value: TipoVinculo; label: string }[] = [
  { value: "CLT", label: "CLT" }, { value: "PJ", label: "PJ" }, { value: "TERCEIRIZADO", label: "Terceirizado" },
  { value: "ESTAGIO", label: "Estágio" }, { value: "TEMPORARIO", label: "Temporário" },
];
const STATUS_OPCOES: { value: StatusFuncionario; label: string }[] = [
  { value: "ATIVO", label: "Ativo" }, { value: "INATIVO", label: "Inativo" }, { value: "AFASTADO", label: "Afastado" },
];

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500 disabled:opacity-60";
const labelCls = "text-xs uppercase tracking-[0.15em] text-neutral-400";
const fieldCls = "space-y-2.5";

interface Props {
  form: FormState;
  setForm: (updater: (f: FormState) => FormState) => void;
  departamentos: Departamento[];
  funcoes: Funcao[];
  funcionarios: Funcionario[];
  funcionarioAtualId?: string;
  readOnly?: boolean;
}

const DadosProfissionaisCard: React.FC<Props> = ({ form, setForm, departamentos, funcoes, funcionarios, funcionarioAtualId, readOnly }) => {
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <SectionCard title="Dados Profissionais" description="Vínculo, departamento e função do colaborador." accent="#A855F7" secondary="#3C82FF" icon={<Building2 size={16} />}>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className={fieldCls}>
          <label className={labelCls}>Matrícula</label>
          <input disabled value={form.matricula} className={inputCls} title="Gerada automaticamente pelo sistema" />
        </div>
        <div className={fieldCls}>
          <label className={labelCls}>Data de Admissão *</label>
          <input disabled={readOnly} type="date" value={form.dataAdmissao} onChange={(e) => set("dataAdmissao", e.target.value)} className={inputCls} />
        </div>
        <div className={fieldCls}>
          <label className={labelCls}>Tipo de Vínculo *</label>
          <select disabled={readOnly} value={form.tipoVinculo} onChange={(e) => set("tipoVinculo", e.target.value as TipoVinculo)} className={inputCls}>
            {TIPO_VINCULO_OPCOES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div className={fieldCls}>
          <label className={labelCls}>Departamento *</label>
          <select disabled={readOnly} value={form.departamentoId} onChange={(e) => set("departamentoId", e.target.value)} className={inputCls}>
            <option value="">Selecione</option>
            {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
          </select>
        </div>
        <div className={fieldCls}>
          <label className={labelCls}>Função *</label>
          <select disabled={readOnly} value={form.funcaoId} onChange={(e) => set("funcaoId", e.target.value)} className={inputCls}>
            <option value="">Selecione</option>
            {funcoes.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
          </select>
        </div>
        <div className={fieldCls}>
          <label className={`${labelCls} flex items-center gap-1.5`}>
            Cargo
            <GlobalHelp helpKey="recursos_humanos.cargo" />
          </label>
          <input disabled={readOnly} value={form.cargo} onChange={(e) => set("cargo", e.target.value)} placeholder="Título do cargo (opcional)" className={inputCls} />
        </div>
        <div className={fieldCls}>
          <label className={labelCls}>Gestor Responsável</label>
          <select disabled={readOnly} value={form.gestorResponsavelId} onChange={(e) => set("gestorResponsavelId", e.target.value)} className={inputCls}>
            <option value="">Nenhum</option>
            {funcionarios.filter((f) => f.id !== funcionarioAtualId).map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
          </select>
        </div>
        <div className={fieldCls}>
          <label className={labelCls}>Status *</label>
          <select disabled={readOnly} value={form.status} onChange={(e) => set("status", e.target.value as StatusFuncionario)} className={inputCls}>
            {STATUS_OPCOES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      </div>
    </SectionCard>
  );
};

export default DadosProfissionaisCard;
