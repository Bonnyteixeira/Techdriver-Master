import { Test, TestingModule } from '@nestjs/testing';

// ─────────────────────────────────────────────────────────────────────────────
//  Etapa 5 — fábrica de testes unitários com dependências automáticas.
//
//  `useMocker` entrega um mock para QUALQUER provider não declarado — o teste
//  não quebra quando outra etapa acrescenta uma dependência ao service (o que
//  aconteceria com uma lista fixa de providers). Cada mock é um Proxy: toda
//  propriedade lida vira um `jest.fn()` estável (a mesma função nas leituras
//  seguintes), com `manager` aninhado para os repositórios TypeORM.
//
//  Uso: `const { modulo, mock } = await montarComMocks(MeuService)` e então
//  `mock(getRepositoryToken(Corrida)).findOne.mockResolvedValue(...)`.
// ─────────────────────────────────────────────────────────────────────────────

export type MockAutomatico = Record<string | symbol, any>;

export function mockAutomatico(): MockAutomatico {
  const props = new Map<string | symbol, unknown>();
  return new Proxy({} as MockAutomatico, {
    get(_alvo, prop) {
      if (prop === 'then') return undefined; // não é uma Promise
      if (!props.has(prop)) props.set(prop, prop === 'manager' ? mockAutomatico() : jest.fn());
      return props.get(prop);
    },
    set(_alvo, prop, valor) {
      props.set(prop, valor);
      return true;
    },
  });
}

export async function montarComMocks<T>(
  servico: new (...args: any[]) => T,
  extras: { provide: unknown; useValue: unknown }[] = [],
): Promise<{ modulo: TestingModule; servico: T; mock: (token: unknown) => MockAutomatico }> {
  const modulo = await Test.createTestingModule({ providers: [servico, ...(extras as any[])] })
    .useMocker(() => mockAutomatico())
    .compile();
  return {
    modulo,
    servico: modulo.get(servico),
    mock: (token: unknown) => modulo.get(token as any, { strict: false }),
  };
}
