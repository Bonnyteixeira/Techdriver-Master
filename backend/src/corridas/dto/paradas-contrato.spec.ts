import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateCorridaDto, MAX_PARADAS_CORRIDA } from './create-corrida.dto';
import { EstimarCorridaDto } from './estimar-corrida.dto';
import { assertParadasDentroDoLimite } from '../paradas.util';

// P0-14 — contrato de paradas. Mesmas opções do ValidationPipe global
// (backend/src/main.ts): whitelist + forbidNonWhitelisted.
const OPCOES = { whitelist: true, forbidNonWhitelisted: true };
const TENANT = '11111111-1111-4111-8111-111111111111';
const PASSAGEIRO = '22222222-2222-4222-8222-222222222222';

const corrida = (paradas: unknown[]) => plainToInstance(CreateCorridaDto, {
  tenantId: TENANT, passageiroId: PASSAGEIRO,
  origemEndereco: 'Rua A, 1', origemLat: -21.13, origemLng: -48.97,
  destinoEndereco: 'Rua B, 2', destinoLat: -21.14, destinoLng: -48.98,
  paradas,
});
const estimativa = (paradas: unknown[]) => plainToInstance(EstimarCorridaDto, {
  tenantId: TENANT, origemLat: -21.13, origemLng: -48.97, destinoLat: -21.14, destinoLng: -48.98, paradas,
});
const parada = (i: number) => ({ endereco: `Parada ${i}`, lat: -21.13 - i / 1000, lng: -48.97 });

const mensagens = async (obj: object) => (await validate(obj, OPCOES)).flatMap((e) => [
  ...Object.values(e.constraints ?? {}),
  ...(e.children ?? []).flatMap((c) => (c.children ?? []).flatMap((cc) => Object.values(cc.constraints ?? {}))),
]);

describe('P0-14 — contrato de paradas (address × endereco)', () => {
  it('aceita parada no contrato `endereco` (o que o app passa a enviar)', async () => {
    expect(await mensagens(corrida([parada(1)]))).toEqual([]);
  });

  it('recusa o contrato antigo do app (`address`) — era o 400 silencioso', async () => {
    const msgs = await mensagens(corrida([{ address: 'Rua C', lat: -21.1, lng: -48.9 }]));
    expect(msgs.join(' ')).toMatch(/address should not exist/);
  });

  it(`aceita até ${MAX_PARADAS_CORRIDA} paradas e recusa a 4ª no create`, async () => {
    expect(await mensagens(corrida([1, 2, 3].map(parada)))).toEqual([]);
    expect((await mensagens(corrida([1, 2, 3, 4].map(parada)))).join(' ')).toMatch(/No máximo 3 paradas/);
  });

  it('a estimativa aplica o mesmo teto e valida cada parada (antes aceitava qualquer objeto)', async () => {
    expect((await mensagens(estimativa([1, 2, 3, 4].map((i) => ({ lat: -21.1 - i / 100, lng: -48.9 }))))).join(' '))
      .toMatch(/No máximo 3 paradas/);
    expect((await mensagens(estimativa([{ lat: 200, lng: -48.9 }]))).join(' ')).toMatch(/latitude/);
    expect((await mensagens(estimativa([{ lat: -21.1, lng: -48.9, extra: 1 }]))).join(' ')).toMatch(/extra should not exist/);
  });

  it('chamada interna (sem DTO HTTP) também respeita o teto', () => {
    expect(() => assertParadasDentroDoLimite([1, 2, 3])).not.toThrow();
    expect(() => assertParadasDentroDoLimite([1, 2, 3, 4])).toThrow(/No máximo 3 paradas/);
    expect(() => assertParadasDentroDoLimite(undefined)).not.toThrow();
  });
});
