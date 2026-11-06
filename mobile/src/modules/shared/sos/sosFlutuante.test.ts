import { mostrarSosFlutuante } from './sosFlutuante';

describe('COMP-F5-01 — SOS flutuante', () => {
  it('aparece do aceite ao fim da viagem e some fora da corrida', () => {
    for (const s of ['MOTORISTA_ACEITO', 'MOTORISTA_A_CAMINHO', 'MOTORISTA_CHEGOU', 'EM_ANDAMENTO']) expect(mostrarSosFlutuante(s)).toBe(true);
    for (const s of ['BUSCANDO_MOTORISTA', 'FINALIZADA', 'CANCELADA', null]) expect(mostrarSosFlutuante(s)).toBe(false);
  });
});
