import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateServiceCategoryDto } from './create-service-category.dto';

// RN-077 — capacidade, bagagem e pet da categoria (cadastro da franquia).
describe('CreateServiceCategoryDto — RN-077', () => {
  const base = {
    name: 'Econômico', description: 'Carro popular', serviceType: 'PASSENGER', vehicleType: 'CARRO', baseFare: 5, pricePerKm: 2, pricePerMinute: 0.5, minimumFare: 9,
    includedDistanceKm: 0, includedTimeMinutes: 0, toleranceMinutes: 5, waitFeePerMinute: 0.5, maxWaitMinutes: 10,
    cancellationFee: 5, freeCancellationMinutes: 2,
  };
  const erros = async (extra: Record<string, unknown>) =>
    (await validate(plainToInstance(CreateServiceCategoryDto, { ...base, ...extra }))).map((e) => e.property);

  it('aceita capacidade/bagagem/pet válidos e também "não informado" (null)', async () => {
    expect(await erros({ maxPassengers: 4, maxLuggage: 2, allowsPets: true })).toEqual([]);
    expect(await erros({ maxPassengers: null, maxLuggage: null })).toEqual([]);
    expect(await erros({ maxLuggage: 0 })).toEqual([]);
  });

  it('recusa capacidade zero/negativa/fracionária e pet não booleano', async () => {
    expect(await erros({ maxPassengers: 0 })).toContain('maxPassengers');
    expect(await erros({ maxPassengers: 2.5 })).toContain('maxPassengers');
    expect(await erros({ maxPassengers: 61 })).toContain('maxPassengers');
    expect(await erros({ maxLuggage: -1 })).toContain('maxLuggage');
    expect(await erros({ allowsPets: 'sim' })).toContain('allowsPets');
  });
});
