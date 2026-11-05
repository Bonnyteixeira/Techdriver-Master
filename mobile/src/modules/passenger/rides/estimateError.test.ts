import { classificarErroEstimativa, bloqueiaSolicitacao } from './estimateError';

describe('P0-13 / RN-043 — fora da área de cobertura no app', () => {
  it('422 FORA_DA_AREA_DE_COBERTURA vira o estado "fora da área" e bloqueia seguir', () => {
    const e = classificarErroEstimativa({ response: { status: 422, data: { code: 'FORA_DA_AREA_DE_COBERTURA', message: 'Ainda não atendemos.' } } });
    expect(e).toEqual({ tipo: 'FORA_DA_AREA', mensagem: 'Ainda não atendemos.' });
    expect(bloqueiaSolicitacao(e)).toBe(true);
  });

  it('formato aninhado do Nest ({ message: { code, message } }) também é reconhecido', () => {
    const e = classificarErroEstimativa({ response: { status: 422, data: { message: { code: 'FORA_DA_AREA_DE_COBERTURA', message: 'fora' } } } });
    expect(e.tipo).toBe('FORA_DA_AREA');
  });

  it('cerca sem embarque (409) mostra o motivo do servidor e bloqueia', () => {
    const e = classificarErroEstimativa({ response: { status: 409, data: { message: 'a cerca "Aeroporto" não permite embarque.' } } });
    expect(e.tipo).toBe('REGIAO_BLOQUEADA');
    expect(e.mensagem).toContain('Aeroporto');
    expect(bloqueiaSolicitacao(e)).toBe(true);
  });

  it('falha de rede: mensagem genérica visível, sem bloquear (pode tentar de novo)', () => {
    const e = classificarErroEstimativa(new Error('Network Error'));
    expect(e.tipo).toBe('OUTRO');
    expect(e.mensagem).toMatch(/tente novamente/);
    expect(bloqueiaSolicitacao(e)).toBe(false);
    expect(bloqueiaSolicitacao(null)).toBe(false);
  });
});
