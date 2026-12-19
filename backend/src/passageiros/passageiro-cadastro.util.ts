import { Passageiro, PassageiroOrigemCadastro } from './entities/passageiro.entity';

// O que falta no cadastro de um passageiro criado pelo PAINEL para ficar igual
// ao autocadastro do app (RegisterPassengerDto): CPF, nascimento, endereço e
// telefone provado por OTP (RN-038). Vazio = cadastro completo. Passageiro do
// app ou avulso da Central nunca cai aqui.
export function pendenciasCadastroPassageiro(
  p: Pick<Passageiro, 'origemCadastro' | 'cpf' | 'birthDate' | 'zipCode' | 'address' | 'addressNumber' | 'neighborhood' | 'city' | 'state'>,
  telefoneVerificado: boolean,
): string[] {
  if (p.origemCadastro !== PassageiroOrigemCadastro.PAINEL) return [];
  const vazio = (v: unknown) => !String(v ?? '').trim();
  const faltando: string[] = [];
  if (vazio(p.cpf)) faltando.push('CPF');
  if (!p.birthDate) faltando.push('Data de nascimento');
  if ([p.zipCode, p.address, p.addressNumber, p.neighborhood, p.city, p.state].some(vazio)) faltando.push('Endereço completo');
  if (!telefoneVerificado) faltando.push('Confirmação do telefone');
  return faltando;
}
