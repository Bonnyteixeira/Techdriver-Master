import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegisterPassengerDto } from './register-passenger.dto';
import { RegisterDriverDto } from '../../driver-registration/dto/register-driver.dto';

// BR-PASS-002 revisada (2026-11-18, decisão do dono): endereço obrigatório no
// cadastro de passageiro e de motorista — a API recusa mesmo se o app for
// burlado (antes a etapa podia ser pulada).
const ENDERECO = {
  zipCode: '15810-476', address: 'Rua Caldas Novas', addressNumber: '95',
  neighborhood: 'Loteamento Cidade Jardim', city: 'Catanduva', state: 'SP',
};
const CAMPOS = ['zipCode', 'address', 'addressNumber', 'neighborhood', 'city', 'state'] as const;

async function errosDeEndereco(Dto: any, endereco: Record<string, unknown>) {
  const erros = await validate(plainToInstance(Dto, endereco) as object);
  return erros.map((e) => e.property).filter((p) => (CAMPOS as readonly string[]).includes(p));
}

describe.each([
  ['passageiro', RegisterPassengerDto],
  ['motorista', RegisterDriverDto],
])('endereço obrigatório no cadastro de %s', (_nome, Dto) => {
  it('endereço completo passa (complemento e país continuam opcionais)', async () => {
    expect(await errosDeEndereco(Dto, ENDERECO)).toEqual([]);
  });

  it('sem endereço: recusa todos os campos obrigatórios', async () => {
    expect((await errosDeEndereco(Dto, {})).sort()).toEqual([...CAMPOS].sort());
  });

  it('CEP incompleto e campos em branco são recusados', async () => {
    const erros = await errosDeEndereco(Dto, { ...ENDERECO, zipCode: '15810', addressNumber: '', city: '' });
    expect(erros.sort()).toEqual(['addressNumber', 'city', 'zipCode']);
  });
});
