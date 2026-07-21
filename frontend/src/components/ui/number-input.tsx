import React, { useEffect, useRef, useState } from "react";

/**
 * NumberInput — campo numérico padrão da plataforma TechDriver.
 *
 * Regra global (PROMPT — Inputs Numéricos):
 * - Ao apagar o conteúdo, o campo fica COMPLETAMENTE vazio (nunca exibe "0"
 *   automático/persistente).
 * - Digitação fluida, sem reposicionamento de cursor nem valores fantasma.
 * - Estado interno em string (rascunho) permite estados intermediários ("4.",
 *   vazio) mantendo o valor numérico do formulário sincronizado.
 *
 * Drop-in: mantém a mesma assinatura usada nos formulários
 *   value: number  ·  onChange: (n: number) => void
 * Basta trocar
 *   <input type="number" value={x} onChange={(e) => setX(Number(e.target.value))} />
 * por
 *   <NumberInput value={x} onChange={setX} />
 *
 * Quando o campo está vazio, `onChange(0)` é emitido (para não quebrar estados
 * tipados como number), porém a EXIBIÇÃO permanece vazia. Validações de
 * obrigatoriedade devem ocorrer apenas ao salvar.
 */

export interface NumberInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> {
  value: number | null | undefined;
  onChange: (value: number) => void;
  /** Permite casas decimais (padrão: true). */
  decimal?: boolean;
}

function toDraft(value: number | null | undefined): string {
  // 0, null e undefined são exibidos como vazio — nunca "0" persistente.
  if (value === null || value === undefined || value === 0 || Number.isNaN(value)) return "";
  return String(value);
}

const NumberInput = React.forwardRef<HTMLInputElement, NumberInputProps>(
  ({ value, onChange, decimal = true, inputMode, ...rest }, ref) => {
    const [draft, setDraft] = useState<string>(() => toDraft(value));
    const lastValue = useRef<number | null | undefined>(value);

    // Sincroniza quando o valor externo muda (ex.: carregar registro para edição)
    // sem sobrescrever um rascunho equivalente (evita "pular" o cursor ao digitar).
    useEffect(() => {
      if (value !== lastValue.current) {
        lastValue.current = value;
        const parsed = draft === "" ? 0 : Number(draft);
        if (parsed !== value) setDraft(toDraft(value));
      }
    }, [value, draft]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      let raw = e.target.value.replace(decimal ? /[^\d.,]/g : /[^\d]/g, "");
      if (decimal) {
        raw = raw.replace(/,/g, ".");
        const parts = raw.split(".");
        if (parts.length > 2) raw = `${parts[0]}.${parts.slice(1).join("")}`;
      }
      setDraft(raw);
      const num = raw === "" || raw === "." ? 0 : Number(raw);
      lastValue.current = num;
      onChange(Number.isNaN(num) ? 0 : num);
    };

    return (
      <input
        ref={ref}
        type="text"
        inputMode={inputMode ?? (decimal ? "decimal" : "numeric")}
        value={draft}
        onChange={handleChange}
        {...rest}
      />
    );
  }
);

NumberInput.displayName = "NumberInput";

export default NumberInput;
