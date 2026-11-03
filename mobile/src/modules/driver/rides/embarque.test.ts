import { corpoIniciar, normalizarCodigo, normalizarPin, validarEntradaEmbarque } from './embarque';
import { embarqueParaMostrar } from '../../passenger/rides/embarquePassageiro';

describe('P0-20 — PIN de embarque (motorista digita, passageiro mostra)', () => {
  it('normaliza o que o motorista digita', () => {
    expect(normalizarPin('48a2-19')).toBe('4821');
    expect(normalizarCodigo('k7 pq-2m9')).toBe('K7PQ2M');
  });

  it('exige o formato antes de chamar o servidor', () => {
    const so = { exigePin: true, exigeCodigo: false };
    expect(validarEntradaEmbarque(so, { pin: '12', codigo: '' })).toMatch(/PIN/);
    expect(validarEntradaEmbarque(so, { pin: '1234', codigo: '' })).toBeNull();
    expect(validarEntradaEmbarque({ exigePin: false, exigeCodigo: true }, { pin: '', codigo: 'ABC' })).toMatch(/código/);
    expect(validarEntradaEmbarque(undefined, { pin: '', codigo: '' })).toBeNull();
  });

  it('o corpo de iniciar só leva o que a corrida exige (antes: iniciar sem PIN nenhum)', () => {
    expect(corpoIniciar({ exigePin: true, exigeCodigo: false }, { pin: '4821', codigo: 'XX' })).toEqual({ pin: '4821' });
    expect(corpoIniciar({ exigePin: true, exigeCodigo: true }, { pin: '4821', codigo: 'K7PQ2M' })).toEqual({ pin: '4821', codigoEmbarque: 'K7PQ2M' });
    expect(corpoIniciar(undefined, { pin: '4821', codigo: '' })).toEqual({});
  });

  it('o passageiro mostra o PIN só quando ele existe', () => {
    expect(embarqueParaMostrar({ embarque: { exigePin: true, pin: '4821', exigeCodigo: false, codigo: null } })).toEqual({ pin: '4821', codigo: null });
    expect(embarqueParaMostrar({ embarque: { exigePin: true, pin: null, exigeCodigo: false, codigo: null } })).toBeNull();
    expect(embarqueParaMostrar({ embarque: undefined })).toBeNull();
  });
});
