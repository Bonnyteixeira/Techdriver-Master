import {
  canonizarTipoChavePix, cpfValido, mascararChavePix, mascararConta, normalizarChavePix, validarContaBancaria,
} from './conta-recebimento.util';

describe('conta de recebimento — validação e mascaramento', () => {
  it('CPF: dígitos verificadores e sequências repetidas', () => {
    expect(cpfValido('529.982.247-25')).toBe(true);
    expect(cpfValido('52998224725')).toBe(true);
    expect(cpfValido('52998224724')).toBe(false);
    expect(cpfValido('111.111.111-11')).toBe(false);
    expect(cpfValido('123')).toBe(false);
    expect(cpfValido(null)).toBe(false);
  });

  it('aceita os dois vocabulários de tipo existentes no sistema', () => {
    expect(canonizarTipoChavePix('TELEFONE')).toBe('PHONE');
    expect(canonizarTipoChavePix('ALEATORIA')).toBe('RANDOM');
    expect(canonizarTipoChavePix('phone')).toBe('PHONE');
    expect(canonizarTipoChavePix('CNPJ')).toBeNull();
  });

  it('normaliza cada tipo de chave no formato do gateway', () => {
    expect(normalizarChavePix('CPF', '529.982.247-25')).toEqual({ tipo: 'CPF', valor: '52998224725' });
    expect(normalizarChavePix('EMAIL', ' Joao.Silva@Gmail.com ')).toEqual({ tipo: 'EMAIL', valor: 'joao.silva@gmail.com' });
    expect(normalizarChavePix('TELEFONE', '(11) 98765-4321')).toEqual({ tipo: 'PHONE', valor: '+5511987654321' });
    expect(normalizarChavePix('PHONE', '+55 11 98765-4321')).toEqual({ tipo: 'PHONE', valor: '+5511987654321' });
    expect(normalizarChavePix('RANDOM', '123E4567-E89B-12D3-A456-426614174000')).toEqual({ tipo: 'RANDOM', valor: '123e4567-e89b-12d3-a456-426614174000' });
  });

  it('recusa chaves inválidas com mensagem para o usuário', () => {
    expect(() => normalizarChavePix('CPF', '111.111.111-11')).toThrow(/CPF inválida/);
    expect(() => normalizarChavePix('EMAIL', 'joao@')).toThrow(/e-mail inválida/);
    expect(() => normalizarChavePix('PHONE', '98765-4321')).toThrow(/telefone inválida/);
    expect(() => normalizarChavePix('PHONE', '(01) 98765-4321')).toThrow(/telefone inválida/);
    expect(() => normalizarChavePix('RANDOM', 'abc')).toThrow(/aleatória inválida/);
    expect(() => normalizarChavePix('CNPJ', '1')).toThrow(/Tipo de chave/);
    expect(() => normalizarChavePix('CPF', '')).toThrow(/Informe/);
  });

  it('conta bancária: titular, CPF, agência, conta e código do banco', () => {
    const ok = { bankCode: '341', agency: '1234', account: '12345-6', accountDigit: '7', holderName: 'Maria Souza', holderCpf: '52998224725' };
    expect(() => validarContaBancaria(ok, true)).not.toThrow();
    expect(() => validarContaBancaria({ ...ok, agency: '1234-X' })).not.toThrow();
    expect(() => validarContaBancaria({ ...ok, bankCode: null }, true)).toThrow(/código do banco/);
    expect(() => validarContaBancaria({ ...ok, bankCode: '34' })).toThrow(/Código do banco inválido/);
    expect(() => validarContaBancaria({ ...ok, agency: '12a4' })).toThrow(/Agência/);
    expect(() => validarContaBancaria({ ...ok, account: 'abc' })).toThrow(/conta inválido/);
    expect(() => validarContaBancaria({ ...ok, holderName: 'Maria' })).toThrow(/nome completo/);
    expect(() => validarContaBancaria({ ...ok, holderCpf: '12345678900' })).toThrow(/CPF do titular/);
  });

  it('mascara sem expor o dado completo', () => {
    expect(mascararChavePix('CPF', '52998224725')).toBe('***.982.247-**');
    expect(mascararChavePix('EMAIL', 'joao.silva@gmail.com')).toBe('jo********@gmail.com');
    expect(mascararChavePix('PHONE', '+5511987654321')).toBe('(**) *****-4321');
    expect(mascararChavePix('RANDOM', '123e4567-e89b-12d3-a456-426614174000')).toBe('123e****-****-4000');
    expect(mascararConta('12345-6')).toBe('****3456');
    expect(mascararChavePix('CPF', '')).toBe('');
  });
});
