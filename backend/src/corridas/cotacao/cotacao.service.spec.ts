import { BadRequestException, ConflictException } from '@nestjs/common';
import { CotacaoService, COTACAO_TTL_SEGUNDOS, divergencia } from './cotacao.service';
import { CorridaCotacao } from './corrida-cotacao.entity';

// RN-041 / P0-12 — cotação com quote_id, validade e preço travado.
const entrada = {
  origemLat: -21.13, origemLng: -48.97, destinoLat: -21.15, destinoLng: -48.99,
  paradas: [{ lat: -21.14, lng: -48.98 }], categoriaId: 'cat-1', serviceOptionIds: ['s-2', 's-1'], cupomCodigo: 'promo10',
};
const cotacao = (over: Partial<CorridaCotacao> = {}): CorridaCotacao => ({
  id: 'q-1', tenantId: 'tenant-A', passageiroId: 'pass-1', solicitanteUserId: 'u-1', categoriaId: 'cat-1',
  origemLat: -21.13, origemLng: -48.97, destinoLat: -21.15, destinoLng: -48.99,
  paradas: [{ lat: -21.14, lng: -48.98 }], serviceOptionIds: ['s-1', 's-2'], cupomCodigo: 'PROMO10',
  distanciaKm: 4.2, tempoMin: 9, fonteRota: 'ROTA_REAL', tarifaBase: 18, taxasAdicionais: 0, totalServicos: 4,
  descontoCupom: 2, total: 20, expiraEm: new Date(Date.now() + 60_000), consumidaEm: null, corridaId: null,
  createdAt: new Date(), ...over,
} as CorridaCotacao);

describe('CotacaoService (RN-041)', () => {
  const repo = { findOne: jest.fn(), save: jest.fn(async (v) => ({ id: 'q-novo', ...v })), create: jest.fn((v) => v), createQueryBuilder: jest.fn() };
  const passageiros = { findOne: jest.fn() };
  const service = new CotacaoService(repo as any, passageiros as any);
  const ctx = { tenantId: 'tenant-A', passageiroId: 'pass-1', entrada };

  beforeEach(() => jest.clearAllMocks());

  it(`emite cotação com validade de ${COTACAO_TTL_SEGUNDOS}s (entre 2 e 5 min), cupom e serviços normalizados`, async () => {
    const antes = Date.now();
    const r = await service.emitir({
      tenantId: 'tenant-A', passageiroId: 'pass-1', solicitanteUserId: 'u-1', entrada,
      resultado: { distanciaKm: 4.2, tempoMin: 9, fonteRota: 'ROTA_REAL', tarifaBase: 18, taxasAdicionais: 0, totalServicos: 4, descontoCupom: 2, total: 20 },
    });
    expect(COTACAO_TTL_SEGUNDOS).toBeGreaterThanOrEqual(120);
    expect(COTACAO_TTL_SEGUNDOS).toBeLessThanOrEqual(300);
    expect(r.quoteId).toBe('q-novo');
    expect(r.expiraEm.getTime() - antes).toBeGreaterThanOrEqual(COTACAO_TTL_SEGUNDOS * 1000 - 50);
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ cupomCodigo: 'PROMO10', serviceOptionIds: ['s-1', 's-2'], total: 20 }));
  });

  it('P0-10 — grava a dinâmica (% e fixo) vigente na cotação, usada depois pelo fechamento', async () => {
    await service.emitir({
      tenantId: 'tenant-A', passageiroId: 'pass-1', solicitanteUserId: 'u-1', entrada,
      resultado: { distanciaKm: 4.2, tempoMin: 9, fonteRota: 'ROTA_REAL', tarifaBase: 18, taxasAdicionais: 4.6, totalServicos: 0, descontoCupom: 0, total: 22.6, acrescimoPercentual: 20, acrescimoFixo: 1 },
    });
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ acrescimoPercentual: 20, acrescimoFixo: 1 }));
  });

  it('P0-10 — daCorrida só acha a cotação do tenant da corrida', async () => {
    repo.findOne.mockResolvedValueOnce(cotacao());
    await service.daCorrida('q-1', 'tenant-A');
    expect(repo.findOne).toHaveBeenCalledWith({ where: { id: 'q-1', tenantId: 'tenant-A' } });
    await expect(service.daCorrida(null, 'tenant-A')).resolves.toBeNull();
  });

  it('passageiro sem quoteId → COTACAO_OBRIGATORIA; painel/agendada sem quoteId segue sem cotação', async () => {
    await expect(service.resolverParaCriacao({ exigida: true, tenantId: 'tenant-A', passageiroId: 'pass-1', entrada }))
      .rejects.toMatchObject({ response: expect.objectContaining({ code: 'COTACAO_OBRIGATORIA' }) });
    await expect(service.resolverParaCriacao({ exigida: false, tenantId: 'tenant-A', passageiroId: null, entrada })).resolves.toBeNull();
  });

  it('cotação válida e igual à corrida pedida é devolvida', async () => {
    repo.findOne.mockResolvedValue(cotacao());
    await expect(service.validar('q-1', ctx)).resolves.toMatchObject({ id: 'q-1', total: 20 });
    expect(repo.findOne).toHaveBeenCalledWith({ where: { id: 'q-1', tenantId: 'tenant-A' } });
  });

  it('cotação de OUTRO passageiro é recusada como inválida (sem confirmar que existe)', async () => {
    repo.findOne.mockResolvedValue(cotacao({ passageiroId: 'pass-OUTRO' }));
    await expect(service.validar('q-1', ctx)).rejects.toMatchObject({ response: expect.objectContaining({ code: 'COTACAO_INVALIDA' }) });
  });

  it('cotação de outro tenant não é encontrada (busca escopada) → inválida', async () => {
    repo.findOne.mockResolvedValue(null);
    await expect(service.validar('q-1', ctx)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('cotação vencida → COTACAO_EXPIRADA', async () => {
    repo.findOne.mockResolvedValue(cotacao({ expiraEm: new Date(Date.now() - 1) }));
    await expect(service.validar('q-1', ctx)).rejects.toMatchObject({ response: expect.objectContaining({ code: 'COTACAO_EXPIRADA' }) });
  });

  it('cotação já usada → 409 COTACAO_JA_USADA', async () => {
    repo.findOne.mockResolvedValue(cotacao({ consumidaEm: new Date() }));
    await expect(service.validar('q-1', ctx)).rejects.toBeInstanceOf(ConflictException);
  });

  it('corrida diferente da cotada (outra categoria / destino / sem cupom) → COTACAO_DIVERGENTE', async () => {
    repo.findOne.mockResolvedValue(cotacao());
    await expect(service.validar('q-1', { ...ctx, entrada: { ...entrada, categoriaId: 'cat-premium' } }))
      .rejects.toMatchObject({ response: expect.objectContaining({ code: 'COTACAO_DIVERGENTE' }) });
    expect(divergencia(cotacao(), { ...entrada, destinoLat: -21.3 })).toBe('destino');
    expect(divergencia(cotacao(), { ...entrada, cupomCodigo: undefined })).toBe('cupom');
    expect(divergencia(cotacao(), { ...entrada, paradas: [] })).toBe('paradas');
    expect(divergencia(cotacao(), { ...entrada, origemLat: undefined })).toBe('origem');
    // 20 m de diferença no GPS ainda é a mesma corrida
    expect(divergencia(cotacao(), { ...entrada, origemLat: -21.13018 })).toBeNull();
  });

  it('consumo é atômico: UPDATE só de cotação não usada e não vencida; 0 linhas → 409', async () => {
    const qb: any = { update: jest.fn().mockReturnThis(), set: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(), execute: jest.fn() };
    const manager: any = { createQueryBuilder: () => qb };
    qb.execute.mockResolvedValueOnce({ affected: 1 });
    await service.consumir(manager, 'q-1', 'corrida-1');
    expect(qb.andWhere).toHaveBeenCalledWith('consumida_em IS NULL');
    expect(qb.andWhere).toHaveBeenCalledWith('expira_em > now()');
    expect(qb.set).toHaveBeenCalledWith(expect.objectContaining({ corridaId: 'corrida-1' }));
    qb.execute.mockResolvedValueOnce({ affected: 0 });
    await expect(service.consumir(manager, 'q-1', 'corrida-2')).rejects.toBeInstanceOf(ConflictException);
  });
});
