import React from "react";
import { Sparkles } from "lucide-react";
import { SectionCard } from "../../components/shared";
import { FormState } from "./types";
import { Departamento, Funcao } from "../../../../services/recursos-humanos-mock.service";

interface Props {
  form: FormState;
  departamentos: Departamento[];
  funcoes: Funcao[];
  onCarregarPermissoesPadrao: () => void;
  readOnly?: boolean;
}

const FuncaoCargoCard: React.FC<Props> = ({ form, departamentos, funcoes, onCarregarPermissoesPadrao, readOnly }) => {
  const departamento = departamentos.find((d) => d.id === form.departamentoId);
  const funcao = funcoes.find((f) => f.id === form.funcaoId);

  return (
    <SectionCard title="Função e Cargo" description="Resumo do posicionamento organizacional definido nos Dados Profissionais." accent="#F59E0B" secondary="#A855F7" icon={<Sparkles size={16} />}>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-3">
          <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Departamento</p>
          <p className="mt-1 text-sm font-semibold text-white">{departamento?.nome ?? "Não definido"}</p>
        </div>
        <div className="rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-3">
          <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Função</p>
          <p className="mt-1 text-sm font-semibold text-white">{funcao?.nome ?? "Não definida"}</p>
        </div>
        <div className="rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-3">
          <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">Cargo</p>
          <p className="mt-1 text-sm font-semibold text-white">{form.cargo || "Não definido"}</p>
        </div>
      </div>

      {!readOnly && (
        <div className="mt-3.5 flex items-start gap-3 rounded-lg border border-neutral-800 bg-neutral-950/60 p-3.5">
          <div className="flex-1">
            <p className="text-sm font-semibold text-white">Permissões Herdadas</p>
            <p className="text-xs text-neutral-500">Carrega automaticamente as permissões padrão configuradas para a função selecionada, substituindo a árvore de permissões da aba abaixo.</p>
          </div>
          <button
            type="button"
            onClick={onCarregarPermissoesPadrao}
            disabled={!form.funcaoId}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#0055FF] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"
          >
            <Sparkles size={14} /> Carregar Permissões Padrão
          </button>
        </div>
      )}
    </SectionCard>
  );
};

export default FuncaoCargoCard;
