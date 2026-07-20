import React, { useState } from "react";
import { Check, X } from "lucide-react";

const NOVA = "__NOVA_CATEGORIA__";

interface CategoriaSelectProps {
  value: string;
  onChange: (v: string) => void;
  opcoes: readonly string[];
  disabled?: boolean;
  className?: string;
}

/** Select de categoria com opção "+ Nova categoria..." — permite escolher uma
 *  das opções predefinidas ou digitar uma categoria nova, que passa a valer
 *  como qualquer outra (aparece normalmente em tabelas, DRE, relatórios etc.,
 *  já que a categoria é armazenada como texto livre). */
export const CategoriaSelect: React.FC<CategoriaSelectProps> = ({ value, onChange, opcoes, disabled, className }) => {
  const [criando, setCriando] = useState(false);
  const [novoNome, setNovoNome] = useState("");

  const inputCls = className ?? "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500 disabled:opacity-60";

  const confirmarNova = () => {
    const nome = novoNome.trim();
    if (!nome) return;
    onChange(nome);
    setCriando(false);
    setNovoNome("");
  };

  if (criando) {
    return (
      <div className="flex gap-1.5">
        <input
          autoFocus
          value={novoNome}
          onChange={(e) => setNovoNome(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); confirmarNova(); } if (e.key === "Escape") setCriando(false); }}
          placeholder="Nome da nova categoria"
          className={inputCls}
        />
        <button type="button" onClick={confirmarNova} disabled={!novoNome.trim()} className="flex h-[42px] w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-800/40 bg-emerald-500/10 text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-40">
          <Check size={16} />
        </button>
        <button type="button" onClick={() => setCriando(false)} className="flex h-[42px] w-10 shrink-0 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-800 text-neutral-300 transition hover:bg-neutral-700">
          <X size={16} />
        </button>
      </div>
    );
  }

  const opcoesCompletas = value && !opcoes.includes(value) ? [...opcoes, value] : opcoes;

  return (
    <select
      disabled={disabled}
      value={value}
      onChange={(e) => { if (e.target.value === NOVA) setCriando(true); else onChange(e.target.value); }}
      className={inputCls}
    >
      {opcoesCompletas.map((o) => <option key={o} value={o}>{o}</option>)}
      <option value={NOVA}>+ Nova categoria...</option>
    </select>
  );
};
