import React from "react";
import { Plus, Trash2 } from "lucide-react";
import ServicoConfigShell from "../../components/ServicoConfigShell";
import NumberInput from "../../../../components/ui/number-input";
import { SectionCard, Toggle } from "../../components/shared";
import { TipoPreco, LABEL_PRECO } from "../../../../services/servicos-personalizados-mock.service";

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-sm text-white outline-none focus:border-blue-500";
const TIPOS: TipoPreco[] = ["FIXO", "PERCENTUAL", "KM", "MINUTO", "FAIXA", "DINAMICA"];

const PrecificacaoPage: React.FC = () => (
  <ServicoConfigShell
    title="Precificação"
    subtitle="Defina como o valor do serviço é calculado."
    acaoAuditoria="ALTERACAO_PRECO"
    buildPatch={(s) => ({ precificacao: s.precificacao })}
  >
    {(s, set) => {
      const p = s.precificacao;
      const upd = (patch: Partial<typeof p>) => set({ precificacao: { ...p, ...patch } });
      return (
        <SectionCard title="Modelo de Preço" description={`Serviço: ${s.nome}`}>
          <div className="flex flex-wrap gap-2">
            {TIPOS.map((t) => (
              <button key={t} type="button" onClick={() => upd({ tipo: t })} className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${p.tipo === t ? "border-[#0055FF] bg-[#0055FF]/15 text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-600"}`}>
                {LABEL_PRECO[t]}
              </button>
            ))}
          </div>

          {p.tipo !== "FAIXA" && p.tipo !== "DINAMICA" && (
            <div className="mt-4 max-w-xs">
              <label className="mb-1 block text-xs uppercase tracking-[0.15em] text-neutral-400">{p.tipo === "PERCENTUAL" ? "Percentual (%)" : p.tipo === "KM" ? "Valor por KM (R$)" : p.tipo === "MINUTO" ? "Valor por Minuto (R$)" : "Valor Fixo (R$)"}</label>
              <NumberInput value={p.valor} onChange={(n) => upd({ valor: n })} className={inputCls} />
            </div>
          )}

          {p.tipo === "FAIXA" && (
            <div className="mt-4 space-y-2">
              <p className="text-xs text-neutral-400">Defina faixas por distância (km) e o valor correspondente.</p>
              {p.faixas.map((f, i) => (
                <div key={i} className="flex items-end gap-2">
                  <div><label className="mb-1 block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Até (km)</label><NumberInput value={f.ateKm} onChange={(n) => upd({ faixas: p.faixas.map((x, j) => j === i ? { ...x, ateKm: n } : x) })} className={`${inputCls} w-28`} /></div>
                  <div><label className="mb-1 block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Valor (R$)</label><NumberInput value={f.valor} onChange={(n) => upd({ faixas: p.faixas.map((x, j) => j === i ? { ...x, valor: n } : x) })} className={`${inputCls} w-28`} /></div>
                  <button type="button" onClick={() => upd({ faixas: p.faixas.filter((_, j) => j !== i) })} className="mb-0.5 flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-rose-400"><Trash2 size={15} /></button>
                </div>
              ))}
              <button type="button" onClick={() => upd({ faixas: [...p.faixas, { ateKm: 0, valor: 0 }] })} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-300"><Plus size={14} /> Adicionar Faixa</button>
            </div>
          )}

          {p.tipo === "DINAMICA" && (
            <div className="mt-4 space-y-3 rounded-lg border border-neutral-800 bg-neutral-950 p-3">
              <p className="text-xs text-neutral-400">Permitir variações de preço por:</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Toggle checked={p.dinamica.horario} onChange={(v) => upd({ dinamica: { ...p.dinamica, horario: v } })} label="Horário" />
                <Toggle checked={p.dinamica.demanda} onChange={(v) => upd({ dinamica: { ...p.dinamica, demanda: v } })} label="Demanda" />
                <Toggle checked={p.dinamica.regiao} onChange={(v) => upd({ dinamica: { ...p.dinamica, regiao: v } })} label="Região" />
                <Toggle checked={p.dinamica.categoria} onChange={(v) => upd({ dinamica: { ...p.dinamica, categoria: v } })} label="Categoria" />
              </div>
            </div>
          )}
        </SectionCard>
      );
    }}
  </ServicoConfigShell>
);

export default PrecificacaoPage;
