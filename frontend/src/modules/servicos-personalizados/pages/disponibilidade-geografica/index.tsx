import React from "react";
import { Plus, Trash2, MapPin, Check, X } from "lucide-react";
import ServicoConfigShell from "../../components/ServicoConfigShell";
import { SectionCard } from "../../components/shared";
import { NivelGeografico, AreaGeografica } from "../../../../services/servicos-personalizados-mock.service";

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-sm text-white outline-none focus:border-blue-500";
const NIVEIS: { value: NivelGeografico; label: string }[] = [
  { value: "ESTADO", label: "Estado" },
  { value: "CIDADE", label: "Cidade" },
  { value: "BAIRRO", label: "Bairro" },
];

function genId() { return `area-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`; }

const DisponibilidadeGeograficaPage: React.FC = () => (
  <ServicoConfigShell
    title="Disponibilidade Geográfica"
    subtitle="Defina onde o serviço está disponível — por estado, cidade ou bairro."
    acaoAuditoria="EDICAO"
    buildPatch={(s) => ({ areas: s.areas })}
  >
    {(s, set) => {
      const areas = s.areas;
      const add = () => set({ areas: [...areas, { id: genId(), nivel: "CIDADE", nome: "", disponivel: true }] });
      const upd = (id: string, patch: Partial<AreaGeografica>) => set({ areas: areas.map((a) => a.id === id ? { ...a, ...patch } : a) });
      const del = (id: string) => set({ areas: areas.filter((a) => a.id !== id) });
      return (
        <SectionCard title="Áreas de Cobertura" description={`Serviço: ${s.nome}`} actions={<button type="button" onClick={add} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0055FF] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={14} /> Adicionar Área</button>}>
          {areas.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-400">Nenhuma área definida — o serviço fica disponível em toda a área de atuação da franquia.</p>
          ) : (
            <div className="space-y-2">
              {areas.map((a) => (
                <div key={a.id} className="flex flex-wrap items-end gap-2 rounded-lg border border-neutral-800 bg-neutral-950 p-2.5">
                  <MapPin size={16} className="mb-2.5 text-neutral-500" />
                  <div>
                    <label className="mb-1 block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Nível</label>
                    <select value={a.nivel} onChange={(e) => upd(a.id, { nivel: e.target.value as NivelGeografico })} className={`${inputCls} w-32`}>
                      {NIVEIS.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}
                    </select>
                  </div>
                  <div className="flex-1 min-w-[160px]">
                    <label className="mb-1 block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Nome</label>
                    <input value={a.nome} onChange={(e) => upd(a.id, { nome: e.target.value })} placeholder={a.nivel === "ESTADO" ? "Ex: SP" : a.nivel === "CIDADE" ? "Ex: Catanduva" : "Ex: Centro"} className={inputCls} />
                  </div>
                  <button type="button" onClick={() => upd(a.id, { disponivel: !a.disponivel })} className={`mb-0.5 inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${a.disponivel ? "border-emerald-700/50 bg-emerald-500/10 text-emerald-200" : "border-rose-700/50 bg-rose-500/10 text-rose-200"}`}>
                    {a.disponivel ? <><Check size={13} /> Disponível</> : <><X size={13} /> Indisponível</>}
                  </button>
                  <button type="button" onClick={() => del(a.id)} className="mb-0.5 flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-rose-400"><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      );
    }}
  </ServicoConfigShell>
);

export default DisponibilidadeGeograficaPage;
