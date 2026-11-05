jest.mock('expo-file-system', () => ({ File: jest.fn() }));
jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), put: jest.fn() } }));

import { montarSlots, resumoSlots } from './vehiclePhotos.service';

const POSICOES = [
  { tipo: 'FRONTAL', rotulo: 'Frontal', principal: true },
  { tipo: 'TRASEIRA', rotulo: 'Traseira' },
  { tipo: 'LATERAL_DIREITA', rotulo: 'Lateral direita' },
  { tipo: 'INTERNA', rotulo: 'Interna' },
];

describe('TELA-40 — fotos do veículo no app do motorista', () => {
  it('monta uma linha por posição da galeria, na ordem da plataforma, sem a principal', () => {
    const slots = montarSlots(POSICOES, [
      { id: 'f2', tipo: 'INTERNA', nome: 'i.jpg', mime: 'image/jpeg', tamanho: 1, atualizadaEm: '2026-11-01' },
    ]);
    expect(slots.map((s) => s.tipo)).toEqual(['TRASEIRA', 'LATERAL_DIREITA', 'INTERNA']);
    expect(slots[2].foto?.id).toBe('f2');
    expect(slots[0].foto).toBeNull();
  });

  it('foto de posição que saiu da configuração não aparece', () => {
    const slots = montarSlots(POSICOES, [{ id: 'x', tipo: 'TETO', nome: 't', mime: 'image/png', tamanho: 1, atualizadaEm: '' }]);
    expect(slots.every((s) => s.foto === null)).toBe(true);
  });

  it('resumo conta as posições com foto', () => {
    const slots = montarSlots(POSICOES, [{ id: 'a', tipo: 'TRASEIRA', nome: 'a', mime: 'image/jpeg', tamanho: 1, atualizadaEm: '' }]);
    expect(resumoSlots(slots)).toBe('1 de 3');
  });
});
