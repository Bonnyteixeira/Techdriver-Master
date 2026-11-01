import { parseCurrency } from '@shared/utils/currency';
import { isValidCPF, isValidEmail } from '@shared/utils/validators';

// Fumaça da infraestrutura de teste do app (jest-expo, Etapa 0 do programa de
// correção da auditoria). Prova que o preset transpila TS e resolve os
// aliases do babel (module-resolver). Testes de verdade entram nas etapas.
describe('infra de teste do app', () => {
  it('resolve aliases e roda utilitários puros', () => {
    expect(parseCurrency('R$ 12,50')).toBe(12.5);
    expect(isValidEmail('passageiro@techdriver.com.br')).toBe(true);
    expect(isValidCPF('111.111.111-11')).toBe(false);
  });
});
