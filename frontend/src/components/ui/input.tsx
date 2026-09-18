import * as React from 'react';
import { cn } from '../../lib/utils';
import GlobalHelp from '../help/GlobalHelp';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  icon?: React.ReactNode;
  /** Código do TGHS (Central de Ajuda Global) — renderiza o ícone de ajuda contextual ao lado do label. */
  helpKey?: string;
}

const inputClasses = (icon?: React.ReactNode, error?: string, className?: string) =>
  cn(
    'flex h-9 w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1 text-sm text-white shadow-sm',
    'placeholder:text-neutral-500',
    'transition-[color,background-color,border-color,box-shadow] duration-150 ease-out',
    'hover:border-neutral-600',
    'focus:outline-none focus:border-blue-500 focus:bg-neutral-800/60 focus:ring-4 focus:ring-blue-500/20',
    'focus:shadow-[0_0_16px_rgba(37,99,235,0.28)]',
    'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-neutral-700',
    'file:border-0 file:bg-transparent file:text-sm file:font-medium',
    icon && 'pl-9',
    error && 'border-red-600 focus:border-red-500 focus:ring-red-500/20 focus:shadow-[0_0_16px_rgba(220,38,38,0.28)]',
    className,
  );

/**
 * Campo numérico da plataforma (regra global de inputs numéricos):
 * ao apagar o conteúdo o campo fica COMPLETAMENTE vazio, nunca exibindo "0"
 * automático/persistente. Mantém a assinatura baseada em evento — os
 * formulários que usam `onChange={(e) => setX(Number(e.target.value))}`
 * continuam funcionando sem alteração (o valor encaminhado já vem saneado).
 */
const NumberModeInput = React.forwardRef<HTMLInputElement, Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>>(
  ({ value, onChange, inputMode, ...props }, ref) => {
    const toDraft = (v: unknown): string => {
      if (v === '' || v === null || v === undefined) return '';
      const n = typeof v === 'number' ? v : Number(v);
      if (Number.isNaN(n) || n === 0) return '';
      return String(v);
    };
    const [draft, setDraft] = React.useState<string>(() => toDraft(value));
    const last = React.useRef<unknown>(value);

    React.useEffect(() => {
      if (value !== last.current) {
        last.current = value;
        const parsed = draft === '' ? 0 : Number(draft);
        if (parsed !== value) setDraft(toDraft(value));
      }
    }, [value, draft]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      let raw = e.target.value.replace(/[^\d.,]/g, '').replace(/,/g, '.');
      const parts = raw.split('.');
      if (parts.length > 2) raw = `${parts[0]}.${parts.slice(1).join('')}`;
      setDraft(raw);
      last.current = raw === '' || raw === '.' ? 0 : Number(raw);
      if (onChange) {
        e.currentTarget.value = raw; // encaminha o valor saneado ao handler do formulário
        onChange(e);
      }
    };

    return (
      <input
        ref={ref}
        type="text"
        inputMode={inputMode ?? 'decimal'}
        value={draft}
        onChange={handleChange}
        {...props}
      />
    );
  },
);
NumberModeInput.displayName = 'NumberModeInput';

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, label, error, icon, helpKey, ...props }, ref) => {
    const composed = inputClasses(icon, error, className);
    return (
      <div className="w-full">
        {label && (
          <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-neutral-400">
            {label}
            {helpKey && <GlobalHelp helpKey={helpKey} />}
          </label>
        )}
        <div className="relative">
          {icon && (
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500">{icon}</span>
          )}
          {type === 'number' ? (
            <NumberModeInput ref={ref} className={composed} {...props} />
          ) : (
            <input type={type} className={composed} ref={ref} {...props} />
          )}
        </div>
        {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
      </div>
    );
  },
);
Input.displayName = 'Input';

export { Input };
