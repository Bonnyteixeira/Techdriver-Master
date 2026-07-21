import React from "react";
import { Filter } from "lucide-react";
import ServicoConfigShell from "../../components/ServicoConfigShell";
import NumberInput from "../../../../components/ui/number-input";
import { SectionCard, Toggle } from "../../components/shared";
import {
  VEICULOS_TIPO, CATEGORIAS_CORRIDA, LABEL_VEICULO, LABEL_CATEGORIA_CORRIDA, VeiculoTipo, CategoriaCorrida,
} from "../../../../services/servicos-personalizados-mock.service";

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500";

function Chips<T extends string>({ options, selected, onToggle, labels }: { options: T[]; selected: T[]; onToggle: (v: T) => void; labels: Record<T, string> }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o} type="button" onClick={() => onToggle(o)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${selected.includes(o) ? "border-[#0055FF] bg-[#0055FF]/15 text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-600"}`}>
          {labels[o]}
        </button>
      ))}
    </div>
  );
}

const ElegibilidadePage: React.FC = () => (
  <ServicoConfigShell
    title="Elegibilidade"
    subtitle="Motor de filtragem para o despacho — quem pode receber corridas com este serviço."
    acaoAuditoria="ALTERACAO_REGRAS"
    buildPatch={(s) => ({ compatibilidade: s.compatibilidade, regras: s.regras })}
  >
    {(s, set) => {
      const c = s.compatibilidade;
      const upd = (patch: Partial<typeof c>) => set({ compatibilidade: { ...c, ...patch } });
      const toggle = <T,>(arr: T[], v: T): T[] => arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
      return (
        <div className="space-y-4">
          <SectionCard title="Regra de Elegibilidade" description={`Serviço: ${s.nome}`}>
            <div className="flex items-start gap-2 rounded-lg border border-blue-800/40 bg-blue-500/5 p-3 text-xs text-blue-200/80">
              <Filter size={15} className="mt-0.5 shrink-0 text-[#3C82FF]" />
              O despacho considerará elegível apenas o motorista/veículo que atender a TODOS os critérios abaixo. Combine com “Bloquear Despacho Incompatível” nas Regras Operacionais.
            </div>
          </SectionCard>

          <div className="grid gap-4 xl:grid-cols-2">
            <SectionCard title="Veículos Permitidos">
              <Chips options={VEICULOS_TIPO} selected={c.veiculosPermitidos} onToggle={(v: VeiculoTipo) => upd({ veiculosPermitidos: toggle(c.veiculosPermitidos, v) })} labels={LABEL_VEICULO} />
            </SectionCard>
            <SectionCard title="Categorias Permitidas">
              <Chips options={CATEGORIAS_CORRIDA} selected={c.categoriasPermitidas} onToggle={(v: CategoriaCorrida) => upd({ categoriasPermitidas: toggle(c.categoriasPermitidas, v) })} labels={LABEL_CATEGORIA_CORRIDA} />
            </SectionCard>
          </div>

          <SectionCard title="Critérios do Motorista">
            <div className="grid gap-4 sm:grid-cols-3">
              <div><label className="mb-1 block text-xs uppercase tracking-[0.15em] text-neutral-400">Avaliação Mínima</label><NumberInput value={c.avaliacaoMinima} onChange={(n) => upd({ avaliacaoMinima: n })} className={inputCls} /></div>
              <div><label className="mb-1 block text-xs uppercase tracking-[0.15em] text-neutral-400">Tempo de Plataforma (meses)</label><NumberInput value={c.tempoPlataformaMeses} onChange={(n) => upd({ tempoPlataformaMeses: n })} decimal={false} className={inputCls} /></div>
              <div className="flex items-end"><Toggle checked={c.documentacaoObrigatoria} onChange={(v) => upd({ documentacaoObrigatoria: v })} label="Documentos Obrigatórios" /></div>
            </div>
          </SectionCard>
        </div>
      );
    }}
  </ServicoConfigShell>
);

export default ElegibilidadePage;
