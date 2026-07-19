import React from "react";
import { ServiceCategory } from "../../../../services/service-categories.service";
import { PagamentoMetodo } from "../../../../services/corridas.service";
import { SectionCard } from "../../components/shared";
import { FormState } from "./types";

const SUGESTOES = ["Passageiro idoso", "Possui bagagem", "Portão azul", "Buscar na recepção", "Cadeirante", "Animal de estimação"];

const FORMAS_PAGAMENTO: { value: PagamentoMetodo; label: string }[] = [
  { value: "DINHEIRO", label: "Dinheiro" },
  { value: "PIX", label: "PIX" },
  { value: "CARTAO_CREDITO", label: "Cartão de Crédito" },
  { value: "CARTAO_DEBITO", label: "Cartão de Débito" },
  { value: "CARTEIRA_DIGITAL", label: "Carteira Digital" },
];

export interface ConfiguracaoCardProps {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  categorias: ServiceCategory[];
}

const ConfiguracaoCard: React.FC<ConfiguracaoCardProps> = ({ form, setForm, categorias }) => {
  const adicionarSugestao = (s: string) => {
    setForm((f) => ({ ...f, observacoesCorrida: f.observacoesCorrida ? `${f.observacoesCorrida}; ${s}` : s }));
  };

  return (
    <SectionCard title="Configuração da Corrida">
      <div className="space-y-3">
        <div className="space-y-1.5">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
          <div className="flex flex-wrap gap-1.5">
            {categorias.length === 0 && <p className="text-xs text-neutral-500">Nenhuma categoria ativa cadastrada.</p>}
            {categorias.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setForm((f) => ({ ...f, categoriaId: c.id }))}
                className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${form.categoriaId === c.id ? "border-[#0047DD] bg-[#0055FF] text-white shadow-[0_0_10px_#3C82FFAA]" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Quantidade de Passageiros</label>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setForm((f) => ({ ...f, qtdPassageiros: n }))}
                className={`h-9 w-9 rounded-lg border text-sm font-semibold transition ${form.qtdPassageiros === n ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Forma de Pagamento</label>
          <div className="flex flex-wrap gap-1.5">
            {FORMAS_PAGAMENTO.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setForm((s) => ({ ...s, pagamentoMetodo: f.value }))}
                className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${form.pagamentoMetodo === f.value ? "border-[#0047DD] bg-[#0055FF] text-white shadow-[0_0_10px_#3C82FFAA]" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Observações da Corrida</label>
          <textarea
            value={form.observacoesCorrida}
            onChange={(e) => setForm((f) => ({ ...f, observacoesCorrida: e.target.value }))}
            rows={2}
            placeholder="Ex.: Passageiro idoso, possui bagagem..."
            className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2.5 text-sm text-white outline-none focus:border-blue-500"
          />
          <div className="flex flex-wrap gap-1.5">
            {SUGESTOES.map((s) => (
              <button key={s} type="button" onClick={() => adicionarSugestao(s)} className="rounded-full border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-[11px] text-neutral-400 transition hover:border-[#0055FF] hover:text-white">
                + {s}
              </button>
            ))}
          </div>
        </div>
      </div>
    </SectionCard>
  );
};

export default ConfiguracaoCard;
