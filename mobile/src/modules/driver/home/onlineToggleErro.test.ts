import { classificarErroFicarOnline } from './onlineToggleErro';

describe('DIA-02 — recusa do servidor ao ficar online', () => {
  it('403 DIARIA_PENDENTE → CTA de pagar a diária (não a tela de conta inativa)', () => {
    const r = classificarErroFicarOnline({ response: { status: 403, data: { code: 'DIARIA_PENDENTE', message: 'Pague a diária de hoje para ficar online.' } } });
    expect(r).toEqual({ tipo: 'DIARIA_PENDENTE', mensagem: 'Pague a diária de hoje para ficar online.' });
  });

  it('outro 403 → situação da conta (P0-16)', () => {
    expect(classificarErroFicarOnline({ response: { status: 403, data: { message: 'Seu cadastro precisa estar ATIVO' } } })).toEqual({ tipo: 'CONTA_INATIVA' });
  });

  it('rede/5xx → falha comum com a mensagem do servidor quando houver', () => {
    expect(classificarErroFicarOnline(new Error('Network Error')).tipo).toBe('FALHA');
    expect(classificarErroFicarOnline({ response: { status: 500, data: { message: 'x' } } })).toEqual({ tipo: 'FALHA', mensagem: 'x' });
  });
});
