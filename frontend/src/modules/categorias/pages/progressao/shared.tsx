import React from 'react';
import { RotateCcw, Save } from 'lucide-react';
import NumberInput from '../../../../components/ui/number-input';
import type { CriteriosDesempenho, RespostaPolitica, SecaoPolitica } from '../../../../services/progressao.service';

export const inputCls =
  'w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white outline-none transition focus:border-[#0055FF]';

export const Cartao: React.FC<{ titulo?: React.ReactNode; descricao?: React.ReactNode; acoes?: React.ReactNode; children: React.ReactNode; className?: string }> = ({
  titulo, descricao, acoes, children, className = '',
}) => (
  <section className={`rounded-xl border border-neutral-800 bg-neutral-950 p-5 ${className}`}>
    {(titulo || acoes) && (
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          {titulo && <h2 className="text-base font-semibold text-white">{titulo}</h2>}
          {descricao && <p className="mt-1 text-sm text-neutral-400">{descricao}</p>}
        </div>
        {acoes && <div className="flex shrink-0 flex-wrap items-center gap-2">{acoes}</div>}
      </div>
    )}
    {children}
  </section>
);

export const Campo: React.FC<{ rotulo: string; ajuda?: string; children: React.ReactNode }> = ({ rotulo, ajuda, children }) => (
  <label className="block space-y-1.5">
    <span className="text-xs font-semibold uppercase tracking-wide text-neutral-400">{rotulo}</span>
    {children}
    {ajuda && <span className="block text-xs text-neutral-500">{ajuda}</span>}
  </label>
);

export const CampoNumero: React.FC<{
  rotulo: string; valor: number; onChange: (n: number) => void; ajuda?: string; sufixo?: string; decimal?: boolean; disabled?: boolean;
}> = ({ rotulo, valor, onChange, ajuda, sufixo, decimal = false, disabled }) => (
  <Campo rotulo={rotulo} ajuda={ajuda}>
    <div className="relative">
      <NumberInput value={valor} onChange={onChange} decimal={decimal} disabled={disabled} className={`${inputCls} ${sufixo ? 'pr-12' : ''} disabled:opacity-60`} />
      {sufixo && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-neutral-500">{sufixo}</span>}
    </div>
  </Campo>
);

export const BotaoPrimario: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className = '', children, ...rest }) => (
  <button
    {...rest}
    className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
  >
    {children}
  </button>
);

export const BotaoSecundario: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className = '', children, ...rest }) => (
  <button
    {...rest}
    className={`inline-flex items-center justify-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm font-semibold text-neutral-200 transition hover:border-[#0055FF] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
  >
    {children}
  </button>
);

/** Selo "Padrão da Matriz" × "Personalizado pela franquia" com o botão de restaurar. */
export const SeloHeranca: React.FC<{ escopo: 'MATRIZ' | 'FRANQUIA'; personalizada: boolean; onRestaurar?: () => void; salvando?: boolean }> = ({
  escopo, personalizada, onRestaurar, salvando,
}) => {
  if (escopo === 'MATRIZ') {
    return <span className="rounded-full border border-blue-800/60 bg-blue-950/40 px-2.5 py-1 text-xs font-semibold text-blue-300">Padrão da rede</span>;
  }
  return personalizada ? (
    <>
      <span className="rounded-full border border-amber-800/60 bg-amber-950/30 px-2.5 py-1 text-xs font-semibold text-amber-300">Personalizado pela franquia</span>
      {onRestaurar && (
        <BotaoSecundario onClick={onRestaurar} disabled={salvando} title="Descarta a personalização e volta a seguir o padrão da Matriz">
          <RotateCcw size={14} /> Usar padrão da Matriz
        </BotaoSecundario>
      )}
    </>
  ) : (
    <span className="rounded-full border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-xs font-semibold text-neutral-300">Seguindo o padrão da Matriz</span>
  );
};

export const BotaoSalvar: React.FC<{ onClick: () => void; salvando?: boolean; alterado?: boolean }> = ({ onClick, salvando, alterado = true }) => (
  <BotaoPrimario onClick={onClick} disabled={salvando || !alterado}>
    <Save size={15} /> {salvando ? 'Salvando...' : 'Salvar'}
  </BotaoPrimario>
);

/** Props comuns dos editores de seção da política. */
export interface EditorSecaoProps {
  politica: RespostaPolitica;
  salvar: (secoes: Partial<Record<SecaoPolitica, unknown>>) => Promise<boolean>;
  salvando: boolean;
}

/** Grade com os 5 critérios de desempenho. */
export const EditorCriterios: React.FC<{ valor: CriteriosDesempenho; onChange: (c: CriteriosDesempenho) => void; disabled?: boolean }> = ({ valor, onChange, disabled }) => {
  const set = (k: keyof CriteriosDesempenho) => (n: number) => onChange({ ...valor, [k]: n });
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <CampoNumero rotulo="Corridas concluídas" valor={valor.minCorridas} onChange={set('minCorridas')} ajuda="Mínimo para ganhar acesso" disabled={disabled} />
      <CampoNumero rotulo="Dias na plataforma" valor={valor.diasMin} onChange={set('diasMin')} ajuda="Desde o cadastro" disabled={disabled} />
      <CampoNumero rotulo="Nota mínima" valor={valor.notaMin} onChange={set('notaMin')} decimal ajuda="0 a 5 (0 = não exige)" disabled={disabled} />
      <CampoNumero rotulo="Aceitação mínima" valor={valor.aceitacaoMin} onChange={set('aceitacaoMin')} sufixo="%" decimal ajuda="0 = não exige" disabled={disabled} />
      <CampoNumero rotulo="Cancelamento máximo" valor={valor.cancelamentoMax} onChange={set('cancelamentoMax')} sufixo="%" decimal ajuda="100 = não exige" disabled={disabled} />
    </div>
  );
};
