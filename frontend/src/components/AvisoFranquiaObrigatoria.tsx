import React from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '../lib/utils';

/**
 * Aviso padrão exibido quando um usuário da Matriz está com "Toda a Rede"
 * selecionado na barra Visualização da Rede e a tela em questão cria/edita
 * um registro que pertence obrigatoriamente a UMA franquia (categorias,
 * tarifas, cupons, serviços personalizados, motoristas, veículos, etc.).
 *
 * Texto idêntico ao usado no formulário de criação de categoria — a regra de
 * negócio é a mesma em todo módulo: decisão comercial/cadastro da unidade.
 */
export const MSG_FRANQUIA_OBRIGATORIA =
  'Você está com Toda a Rede selecionado. Escolha uma franquia específica na barra acima — categorias e preços são configuração de cada unidade.';

interface Props {
  /** Sobrescreve o texto padrão quando o módulo precisa de um enunciado próprio. */
  children?: React.ReactNode;
  className?: string;
}

const AvisoFranquiaObrigatoria: React.FC<Props> = ({ children, className }) => (
  <div
    className={cn(
      'flex items-start gap-2.5 rounded-lg border border-amber-800/40 bg-amber-950/20 p-4 text-sm text-amber-300',
      className,
    )}
  >
    <AlertCircle size={18} className="mt-0.5 shrink-0" />
    <span>
      {children ?? (
        <>
          Você está com <strong>Toda a Rede</strong> selecionado. Escolha uma franquia específica na barra acima —
          categorias e preços são configuração de cada unidade.
        </>
      )}
    </span>
  </div>
);

export default AvisoFranquiaObrigatoria;
