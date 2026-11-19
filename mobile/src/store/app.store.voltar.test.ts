jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import { useAppStore } from './app.store';

// "Voltar" na 1ª etapa do cadastro (achado no teste no aparelho): reabre o
// onboarding direto na escolha de perfil e esquece o perfil pendente.
describe('voltarParaEscolhaDePerfil', () => {
  it('reabre o onboarding na escolha de perfil, sem perfil pendente', () => {
    useAppStore.setState({ onboardingDone: true, pendingRole: 'passenger', onboardingNaEscolhaDePerfil: false });
    useAppStore.getState().voltarParaEscolhaDePerfil();
    const s = useAppStore.getState();
    expect(s.onboardingDone).toBe(false);
    expect(s.pendingRole).toBeNull();
    expect(s.onboardingNaEscolhaDePerfil).toBe(true);
  });

  it('concluir o onboarding de novo limpa o atalho (próxima abertura volta à Splash)', () => {
    useAppStore.getState().voltarParaEscolhaDePerfil();
    useAppStore.getState().setOnboardingDone(true);
    expect(useAppStore.getState().onboardingNaEscolhaDePerfil).toBe(false);
  });
});
