import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Executa `fn` uma vez ao montar / quando `deps` mudam, e a cada `intervalMs`
 * — mas SÓ enquanto a aba está visível (Sprint Final de Hardening — §4).
 *
 * • Aba oculta  → o timer segue existindo, mas o tick não dispara requisição.
 * • Aba volta   → refresh imediato + retoma o ritmo normal.
 * • Um único timer, sem chamadas concorrentes duplicadas, sem update após
 *   unmount (o chamador deve respeitar o AbortSignal / flag de cancelado que
 *   preferir; aqui garantimos apenas que `fn` não é chamada depois de limpar).
 *
 * Não muda a UX nem os intervalos — só evita polling desperdiçado em background.
 */
export function useVisiblePolling(fn: () => void, intervalMs: number, deps: unknown[]): void {
  const fnRef = useRef(fn);
  // Ref atualizada no commit (não durante o render) — o timer e o listener de
  // visibilidade sempre chamam a `fn` mais recente sem reiniciar o intervalo.
  useLayoutEffect(() => { fnRef.current = fn; });

  useEffect(() => {
    let vivo = true;
    const run = () => { if (vivo && document.visibilityState === "visible") fnRef.current(); };

    // carga inicial (independente de visibilidade — a tela acabou de abrir)
    if (vivo) fnRef.current();

    const timer = window.setInterval(run, intervalMs);

    const onVisibility = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      vivo = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalMs, ...deps]);
}
