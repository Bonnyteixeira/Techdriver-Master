import React from "react";
import ServicoConfigShell from "../../components/ServicoConfigShell";
import NumberInput from "../../../../components/ui/number-input";
import { SectionCard, Toggle } from "../../components/shared";
import CategoriasCorridaChips from "../../components/CategoriasCorridaChips";
import {
  VEICULOS_TIPO, LABEL_VEICULO, VeiculoTipo,
} from "../../../../services/servicos-personalizados-mock.service";

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-sm text-white outline-none focus:border-blue-500";

function Chips<T extends string>({ options, selected, onToggle, labels, accent }: { options: T[]; selected: T[]; onToggle: (v: T) => void; labels: Record<T, string>; accent: "blue" | "rose" }) {
  const on = accent === "blue" ? "border-[#0055FF] bg-[#0055FF]/15 text-white" : "border-rose-600 bg-rose-500/15 text-rose-200";
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o} type="button" onClick={() => onToggle(o)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${selected.includes(o) ? on : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-600"}`}>
          {labels[o]}
        </button>
      ))}
    </div>
  );
}

const CompatibilidadesPage: React.FC = () => (
  <ServicoConfigShell
    title="Compatibilidades"
    subtitle="Defina com quais motoristas, veículos e categorias o serviço é compatível."
    acaoAuditoria="EDICAO"
    buildPatch={(s) => ({ compatibilidade: s.compatibilidade })}
  >
    {(s, set) => {
      const c = s.compatibilidade;
      const upd = (patch: Partial<typeof c>) => set({ compatibilidade: { ...c, ...patch } });
      const toggle = <T,>(arr: T[], v: T): T[] => arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
      return (
        <div className="grid gap-4 xl:grid-cols-3">
          <SectionCard title="Motoristas">
            <div className="space-y-3">
              <Toggle checked={c.aceitaPet} onChange={(v) => upd({ aceitaPet: v })} label="Aceita Pet" />
              <Toggle checked={c.documentacaoObrigatoria} onChange={(v) => upd({ documentacaoObrigatoria: v })} label="Documentação Obrigatória" />
              <div><label className="mb-1 block text-xs uppercase tracking-[0.15em] text-neutral-400">Avaliação Mínima</label><NumberInput value={c.avaliacaoMinima} onChange={(n) => upd({ avaliacaoMinima: n })} className={inputCls} /></div>
              <div><label className="mb-1 block text-xs uppercase tracking-[0.15em] text-neutral-400">Tempo de Plataforma (meses)</label><NumberInput value={c.tempoPlataformaMeses} onChange={(n) => upd({ tempoPlataformaMeses: n })} decimal={false} className={inputCls} /></div>
            </div>
          </SectionCard>

          <SectionCard title="Veículos">
            <div className="space-y-4">
              <div>
                <p className="mb-1.5 text-xs uppercase tracking-[0.15em] text-emerald-300">Permitidos</p>
                <Chips options={VEICULOS_TIPO} selected={c.veiculosPermitidos} onToggle={(v: VeiculoTipo) => upd({ veiculosPermitidos: toggle(c.veiculosPermitidos, v) })} labels={LABEL_VEICULO} accent="blue" />
              </div>
              <div>
                <p className="mb-1.5 text-xs uppercase tracking-[0.15em] text-rose-300">Bloqueados</p>
                <Chips options={VEICULOS_TIPO} selected={c.veiculosBloqueados} onToggle={(v: VeiculoTipo) => upd({ veiculosBloqueados: toggle(c.veiculosBloqueados, v) })} labels={LABEL_VEICULO} accent="rose" />
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Categorias de Corrida" description="Categorias reais e ativas da operação. Nenhuma selecionada = compatível com todas.">
            <CategoriasCorridaChips selected={c.categoriasPermitidas} onChange={(ids) => upd({ categoriasPermitidas: ids })} />
          </SectionCard>
        </div>
      );
    }}
  </ServicoConfigShell>
);

export default CompatibilidadesPage;
