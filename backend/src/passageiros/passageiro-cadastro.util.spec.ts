import { pendenciasCadastroPassageiro } from './passageiro-cadastro.util';
import { PassageiroOrigemCadastro } from './entities/passageiro.entity';
import { cadastroPainelIncompleto } from '../motoristas/motorista-cadastro.util';
import { MotoristaOrigem } from '../motoristas/entities/motorista.entity';

describe('Completar cadastro — o que falta', () => {
  const completo = {
    origemCadastro: PassageiroOrigemCadastro.PAINEL, cpf: '52998224725', birthDate: new Date('1990-01-01'),
    zipCode: '15800-000', address: 'Rua A', addressNumber: '1', neighborhood: 'Centro', city: 'Catanduva', state: 'SP',
  } as any;

  it('passageiro do painel completo e com telefone verificado não tem pendência', () => {
    expect(pendenciasCadastroPassageiro(completo, true)).toEqual([]);
  });

  it('lista CPF, nascimento, endereço e telefone quando faltam', () => {
    const p = { ...completo, cpf: null, birthDate: null, addressNumber: ' ' };
    expect(pendenciasCadastroPassageiro(p, false)).toEqual(['CPF', 'Data de nascimento', 'Endereço completo', 'Confirmação do telefone']);
  });

  it('passageiro do app ou avulso da Central nunca cai no "completar cadastro"', () => {
    expect(pendenciasCadastroPassageiro({ ...completo, origemCadastro: PassageiroOrigemCadastro.APP, cpf: null }, false)).toEqual([]);
  });

  it('motorista do painel sem aceite do contrato está incompleto; autocadastro nunca', () => {
    expect(cadastroPainelIncompleto({ origem: MotoristaOrigem.PAINEL, contractAcceptedAt: null } as any)).toBe(true);
    expect(cadastroPainelIncompleto({ origem: MotoristaOrigem.PAINEL, contractAcceptedAt: new Date() } as any)).toBe(false);
    expect(cadastroPainelIncompleto({ origem: MotoristaOrigem.AUTOCADASTRO, contractAcceptedAt: null } as any)).toBe(false);
  });
});
