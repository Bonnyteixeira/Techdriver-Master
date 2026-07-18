import { useEffect } from 'react';

// Campos navegáveis via Enter — inputs e selects nativos, exceto ocultos/desabilitados.
// Textareas ficam de fora de propósito (Enter deve quebrar linha).
const FOCUSABLE_SELECTOR = 'input:not([type="hidden"]):not([disabled]), select:not([disabled])';

/**
 * Faz a tecla Enter navegar para o próximo campo do formulário (como Tab),
 * e submeter o formulário quando pressionada no último campo.
 * Escopo: qualquer elemento dentro de uma tag <form>. Inputs fora de formulário
 * (ex: caixas de busca, chat) e handlers de Enter já existentes (que chamam
 * preventDefault) não são afetados.
 */
export default function EnterKeyNavigation() {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing) return;

      const target = event.target as HTMLElement | null;
      if (!target) return;

      const form = target.closest('form');
      if (!form) return;

      const fields = Array.from(form.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null
      );
      const currentIndex = fields.indexOf(target);
      if (currentIndex === -1) return;

      event.preventDefault();

      const next = fields[currentIndex + 1];
      if (next) {
        next.focus();
        return;
      }

      const submitButton = form.querySelector<HTMLButtonElement>('button[type="submit"]:not([disabled])');
      submitButton?.click();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  return null;
}
