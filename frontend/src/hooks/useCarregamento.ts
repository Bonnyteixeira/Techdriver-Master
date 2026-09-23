import { DependencyList, useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

export interface Carregamento {
  /** true desde o render em que `deps` mudaram (ou `recarregar()` foi chamado) até o loader terminar. */
  loading: boolean;
  /**
   * Dispara o loader de novo com as mesmas deps (ex.: depois de salvar/excluir).
   * A Promise resolve quando esse recarregamento termina — `await recarregar()`
   * equivale ao antigo `await carregar()`.
   */
  recarregar: () => Promise<void>;
}

/**
 * Carregamento de dados de tela, sem `setState` síncrono dentro do effect.
 *
 * O padrão antigo (`useEffect(() => { setLoading(true); svc.list().then(...).finally(() => setLoading(false)) }, [deps])`)
 * forçava um render em cascata a cada troca de deps (regra `react-hooks/set-state-in-effect`)
 * e ainda deixava um frame com dados velhos e `loading=false` entre a troca de franquia
 * e o effect rodar. Aqui `loading` é DERIVADO: compara a chave das deps atuais com a
 * chave do último carregamento concluído — então fica `true` já no mesmo render em que
 * as deps mudam, e só volta a `false` quando o loader daquela chave terminar (uma
 * resposta de chave antiga nunca marca a atual como concluída).
 *
 * `carregar` recebe `ativo()` — false depois que as deps mudaram / a tela desmontou —
 * para quem quiser descartar respostas atrasadas. Ele roda fora do corpo síncrono do
 * effect (microtask), então pode chamar setters livremente.
 *
 * `deps` precisam ser serializáveis (ids, strings, números, filtros simples) — viram a chave.
 */
export function useCarregamento(carregar: (ativo: () => boolean) => unknown, deps: DependencyList): Carregamento {
  const [versao, setVersao] = useState(0);
  const chave = JSON.stringify([versao, ...deps]);
  const [concluida, setConcluida] = useState<string | null>(null);
  const executar = useEffectEvent(carregar);
  const aguardando = useRef<Array<() => void>>([]);

  useEffect(() => {
    let ativo = true;
    Promise.resolve()
      .then(() => executar(() => ativo))
      .finally(() => {
        if (!ativo) return;
        setConcluida(chave);
        const resolver = aguardando.current;
        aguardando.current = [];
        resolver.forEach((r) => r());
      });
    return () => { ativo = false; };
  }, [chave]);

  const recarregar = useCallback(
    () => new Promise<void>((resolve) => {
      aguardando.current.push(resolve);
      setVersao((v) => v + 1);
    }),
    [],
  );

  return { loading: concluida !== chave, recarregar };
}
