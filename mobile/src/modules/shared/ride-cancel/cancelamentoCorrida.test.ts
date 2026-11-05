import { MOTIVOS_CANCELAMENTO_MOTORISTA, MOTIVOS_CANCELAMENTO_PASSAGEIRO, textoTaxaCancelamento } from './cancelamentoCorrida';

describe('RN-055 — texto da taxa de cancelamento (TELA-23)', () => {
  it('mostra o valor devolvido pelo servidor quando cobrável', () => {
    expect(textoTaxaCancelamento({ cobravel: true, valor: 7.5, gratisAte: null, motivo: 'Motorista já está no local de embarque' }))
      .toBe('Será cobrada a taxa de cancelamento de R$ 7,50 (motorista já está no local de embarque).');
  });

  it('informa o fim da janela gratuita enquanto ela vale', () => {
    const gratisAte = new Date(2026, 10, 5, 10, 2).toISOString();
    expect(textoTaxaCancelamento({ cobravel: false, valor: 0, gratisAte, motivo: 'x' }, new Date(2026, 10, 5, 10, 1)))
      .toBe('Cancelamento sem taxa até 10:02.');
    expect(textoTaxaCancelamento({ cobravel: false, valor: 0, gratisAte: null, motivo: 'x' })).toBe('Cancelamento sem taxa.');
  });

  it('sem consulta não promete cancelamento grátis', () => {
    expect(textoTaxaCancelamento(null)).toMatch(/pode ser cobrada/);
  });

  it('cada papel tem a sua lista de motivos, com "Outro motivo"', () => {
    expect(MOTIVOS_CANCELAMENTO_PASSAGEIRO).toContain('Outro motivo');
    expect(MOTIVOS_CANCELAMENTO_MOTORISTA).toContain('Outro motivo');
  });
});
