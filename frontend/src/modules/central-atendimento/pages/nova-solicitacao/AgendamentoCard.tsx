import React from "react";
import { SectionCard } from "../../components/shared";
import { FormState } from "./types";

export interface AgendamentoCardProps {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
}

const AgendamentoCard: React.FC<AgendamentoCardProps> = ({ form, setForm }) => (
  <SectionCard title="Agendamento">
    <div className="space-y-3">
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => setForm((f) => ({ ...f, tipoAgendamento: "IMEDIATA" }))}
          className={`flex-1 rounded-lg border px-3.5 py-2.5 text-sm font-semibold transition ${form.tipoAgendamento === "IMEDIATA" ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}
        >
          Corrida Imediata
        </button>
        <button
          type="button"
          onClick={() => setForm((f) => ({ ...f, tipoAgendamento: "AGENDADA" }))}
          className={`flex-1 rounded-lg border px-3.5 py-2.5 text-sm font-semibold transition ${form.tipoAgendamento === "AGENDADA" ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}
        >
          Corrida Agendada
        </button>
      </div>

      {form.tipoAgendamento === "AGENDADA" && (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data</label>
            <input type="date" value={form.dataAgendamento} onChange={(e) => setForm((f) => ({ ...f, dataAgendamento: e.target.value }))} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
          </div>
          <div className="space-y-1">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Hora</label>
            <input type="time" value={form.horaAgendamento} onChange={(e) => setForm((f) => ({ ...f, horaAgendamento: e.target.value }))} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
          </div>
        </div>
      )}
    </div>
  </SectionCard>
);

export default AgendamentoCard;
