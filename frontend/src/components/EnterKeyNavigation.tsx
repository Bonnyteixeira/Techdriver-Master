import { useEffect } from 'react';

// Campos navegáveis via Enter — inputs e selects nativos, exceto ocultos/desabilitados.
// Textareas ficam de fora de propósito (Enter deve quebrar linha).
const FOCUSABLE_SELECTOR = 'input:not([type="hidden"]):not([disabled]), select:not([disabled])';

/**
 * Faz a tecla Enter navegar para o próximo campo (como Tab), e submeter/confirmar
 * quando pressionada no último campo.
 *
 * Escopo do "próximo campo": a tag <form> mais próxima, se existir; senão o modal
 * (Radix Dialog, role="dialog") mais próximo, se o campo estiver dentro de um;
 * senão a página inteira. A maioria das telas do painel (Nova Solicitação,
 * cadastros em cards, etc.) não usa <form>/<button type="submit"> — são divs com
 * onClick — por isso o fallback por página é o caminho comum, não a exceção.
 *
 * Campos fora desse fluxo (ex.: autocomplete do Google Places, que usa Enter para
 * confirmar a sugestão selecionada) não são afetados: qualquer handler existente
 * que já chame preventDefault() faz este listener ignorar o evento.
 */
export default function EnterKeyNavigation() {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing) return;

      const target = event.target as HTMLElement | null;
      if (!target) return;

      const form = target.closest('form');
      const scope = form ?? target.closest<HTMLElement>('[role="dialog"]') ?? document.body;

      const fields = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null
      );
      const currentIndex = fields.indexOf(target);
      if (currentIndex === -1) return;

      event.preventDefault();

      const next = fields[currentIndex + 1];
      if (next) {
        next.focus();
        if (next instanceof HTMLInputElement) next.select();
        return;
      }

      // Último campo: só aciona um envio automático se houver um botão de
      // submit explícito — nunca "adivinha" qual botão clicar num grupo de
      // type="button" (evita disparar ações destrutivas por engano).
      const submitButton = scope.querySelector<HTMLButtonElement>('button[type="submit"]:not([disabled])');
      submitButton?.click();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  return null;
}
