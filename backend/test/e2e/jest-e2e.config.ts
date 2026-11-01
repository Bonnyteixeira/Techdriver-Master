import type { Config } from 'jest';

// Suíte e2e do fluxo de mobilidade (programa de correção da auditoria
// docs/auditoria/AUDITORIA-FLUXO-MOBILIDADE.md). Diferente da suíte unitária
// (jest.config.ts, rootDir src/): aqui os testes falam com a API REAL da
// stack Docker (container techdriver_backend → PgBouncer → Postgres com RLS),
// com JWT assinado localmente pelo JWT_SECRET da própria stack.
// Rodar com: npm run test:e2e   (ver test/e2e/README.md)
const config: Config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.e2e-spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': ['ts-jest', { tsconfig: '<rootDir>/../../tsconfig.spec.json' }],
  },
  testEnvironment: 'node',
  // A API real atravessa rede, PgBouncer e RLS — 5 s (padrão) é pouco sob carga.
  testTimeout: 30000,
  // Os cenários de corrida disputam o mesmo motorista/passageiro de fixture:
  // nunca em paralelo.
  maxWorkers: 1,
  verbose: true,
};

export default config;
