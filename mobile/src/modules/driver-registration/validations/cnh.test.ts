// RN-039 — CNH obrigatória na Etapa de dados pessoais do autocadastro.
import { validatePersonalData, isFutureOrToday } from './driverRegistration.schema';

const base = { name: 'Ana', lastName: 'Lima', email: 'ana@x.com', phone: '(11) 99999-9999', cpf: '529.982.247-25', birthDate: '01/01/1990', sexo: 'FEMININO' as const };

describe('RN-039 — validação da CNH no app', () => {
  it('sem CNH: bloqueia a etapa', () => {
    const e = validatePersonalData({ ...base, cnhNumero: '', cnhCategoria: null, cnhValidade: '' });
    expect(e.cnhNumero).toBeDefined();
    expect(e.cnhCategoria).toBeDefined();
    expect(e.cnhValidade).toBeDefined();
  });
  it('CNH válida passa', () => {
    expect(validatePersonalData({ ...base, cnhNumero: '12345678901', cnhCategoria: 'B', cnhValidade: '31/12/2099' })).toEqual({});
  });
  it('CNH vencida é recusada', () => {
    expect(validatePersonalData({ ...base, cnhNumero: '12345678901', cnhCategoria: 'B', cnhValidade: '01/01/2020' }).cnhValidade).toBe('CNH vencida');
  });
  it('data impossível não passa como futura', () => {
    expect(isFutureOrToday('31/02/2099')).toBe(false);
  });
});
