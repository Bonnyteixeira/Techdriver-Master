import React, { useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { HelpCircle } from "lucide-react";
import { useGlobalHelp } from "../../contexts/GlobalHelpContext";
import { cn } from "../../lib/utils";

export interface GlobalHelpProps {
  /** Código único do conteúdo de ajuda (`HelpContent.codigo`, cadastrado em Plataforma & Integrações → Central de Ajuda Global). */
  helpKey: string;
  className?: string;
}

/**
 * TGHS — TechDriver Global Help System. Ícone de ajuda contextual reutilizável.
 * Desktop: abre no hover, fecha ao tirar o mouse. Mobile: abre no toque, fecha
 * ao tocar fora. Não faz nenhuma requisição própria — lê do cache carregado
 * uma única vez por sessão em GlobalHelpContext. Se o `helpKey` não tiver
 * conteúdo cadastrado (ainda), o componente não renderiza nada — sem ícone
 * quebrado, sem tooltip vazio fingindo ter conteúdo.
 */
const GlobalHelp: React.FC<GlobalHelpProps> = ({ helpKey, className }) => {
  const { getHelp } = useGlobalHelp();
  const help = getHelp(helpKey);
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);

  if (!help) return null;

  const openNow = () => {
    window.clearTimeout(closeTimer.current);
    setOpen(true);
  };
  const closeSoon = () => {
    closeTimer.current = window.setTimeout(() => setOpen(false), 120);
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`Ajuda sobre ${help.titulo}`}
          onMouseEnter={openNow}
          onMouseLeave={closeSoon}
          onFocus={openNow}
          onBlur={closeSoon}
          className={cn(
            "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-neutral-500 outline-none transition hover:text-blue-400 focus-visible:ring-2 focus-visible:ring-blue-500",
            className,
          )}
        >
          <HelpCircle size={14} aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          onMouseEnter={openNow}
          onMouseLeave={closeSoon}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          sideOffset={8}
          align="start"
          collisionPadding={12}
          className="z-50 w-72 rounded-xl border border-neutral-700 bg-neutral-900 p-3.5 text-sm text-neutral-200 shadow-xl animate-fade-in"
        >
          <p className="font-semibold text-white">{help.titulo}</p>
          <p className="mt-1 text-neutral-300">{help.descricao}</p>
          {help.exemplo && (
            <p className="mt-2 text-xs text-neutral-400">
              <span className="font-semibold text-neutral-300">Exemplo:</span> {help.exemplo}
            </p>
          )}
          {help.impacto && (
            <p className="mt-1 text-xs text-neutral-400">
              <span className="font-semibold text-neutral-300">Impacto:</span> {help.impacto}
            </p>
          )}
          {help.boasPraticas && (
            <p className="mt-1 text-xs text-neutral-400">
              <span className="font-semibold text-neutral-300">Recomendação:</span> {help.boasPraticas}
            </p>
          )}
          <Popover.Arrow className="fill-neutral-700" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};

export default GlobalHelp;
