import { ConflictException, ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { CotacaoController } from './cotacao.controller';
import { Role } from '../../roles/roles.enum';

// C-07 (movido de corridas.controller.spec) + RN-041 — a estimativa emite cotação.
describe('CotacaoController — POST /corridas/estimar', () => {
  const corridas = { estimarCorrida: jest.fn() };
  const cotacoes = { passageiroDoUsuario: jest.fn(), emitir: jest.fn() };
  const controller = new CotacaoController(corridas as any, cotacoes as any);
  const corpo = (tenantId: string) => ({ tenantId, origemLat: -21.1, origemLng: -48.9, destinoLat: -21.2, destinoLng: -49 }) as any;
  const estimativa = { distanciaKm: 3, tempoMin: 8, fonteRota: 'ESTIMATIVA_LINHA_RETA', tarifaBase: 10, taxasAdicionais: 0, totalServicos: 0, descontoCupom: 0, total: 10 };

  beforeEach(() => {
    jest.clearAllMocks();
    corridas.estimarCorrida.mockResolvedValue(estimativa);
    cotacoes.emitir.mockResolvedValue({ quoteId: 'q-1', expiraEm: new Date('2026-11-01T12:05:00Z') });
  });

  it('PASSENGER: tenant e dono da cotação vêm do perfil de passageiro do JWT (corpo ignorado)', async () => {
    cotacoes.passageiroDoUsuario.mockResolvedValue({ id: 'pass-1', tenantId: 'tenant-A' });
    const res = await controller.estimar(corpo('tenant-OUTRO'), { role: Role.PASSENGER, tenantId: 'tenant-A', sub: 'u-1' } as any);
    expect(corridas.estimarCorrida).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A', passageiroId: 'pass-1' }));
    expect(cotacoes.emitir).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A', passageiroId: 'pass-1', solicitanteUserId: 'u-1', resultado: estimativa }));
    expect(res.data).toEqual(expect.objectContaining({ total: 10, quoteId: 'q-1', validadeSegundos: 300 }));
  });

  it('PASSENGER sem perfil de passageiro: 403', async () => {
    cotacoes.passageiroDoUsuario.mockResolvedValue(null);
    await expect(controller.estimar(corpo('tenant-A'), { role: Role.PASSENGER, tenantId: 'tenant-A', sub: 'u-x' } as any))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(cotacoes.emitir).not.toHaveBeenCalled();
  });

  it('TENANT_ADMIN: travado no tenant do JWT; cotação sem passageiro', async () => {
    await controller.estimar(corpo('tenant-OUTRO'), { role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sub: 'adm' } as any);
    expect(corridas.estimarCorrida).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A' }));
    expect(cotacoes.emitir).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A', passageiroId: null }));
  });

  it('MASTER_ADMIN: pode escolher o tenant pelo corpo', async () => {
    await controller.estimar(corpo('tenant-Z'), { role: Role.MASTER_ADMIN, tenantId: undefined, sub: 'm1' } as any);
    expect(corridas.estimarCorrida).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-Z' }));
  });
});

// P2-08 — estimativa em lote: uma chamada para a lista de categorias.
describe('CotacaoController — POST /corridas/estimar/lote', () => {
  const corridas = { estimarCorrida: jest.fn(), etaMotoristaPorCategoria: jest.fn() };
  const cotacoes = { passageiroDoUsuario: jest.fn(), emitir: jest.fn() };
  const controller = new CotacaoController(corridas as any, cotacoes as any);
  const passageiro = { role: Role.PASSENGER, tenantId: 'tenant-A', sub: 'u-1' } as any;
  const corpo = (categoriaIds: string[]) => ({ tenantId: 'tenant-OUTRO', origemLat: -21.1, origemLng: -48.9, destinoLat: -21.2, destinoLng: -49, categoriaIds }) as any;

  beforeEach(() => {
    jest.clearAllMocks();
    cotacoes.passageiroDoUsuario.mockResolvedValue({ id: 'pass-1', tenantId: 'tenant-A' });
    let n = 0;
    cotacoes.emitir.mockImplementation(async () => ({ quoteId: `q-${++n}`, expiraEm: new Date() }));
    corridas.estimarCorrida.mockImplementation(async (p: any) => ({ distanciaKm: 3, tempoMin: 8, total: p.categoriaId === 'cat-1' ? 10 : 15 }));
    corridas.etaMotoristaPorCategoria.mockResolvedValue(new Map());
  });

  it('cada categoria sai com o próprio total e a própria cotação, no tenant do passageiro', async () => {
    const res = await controller.estimarLote(corpo(['cat-1', 'cat-2', 'cat-1']), passageiro);
    expect(res.data).toHaveLength(2); // duplicata removida
    expect(res.data[0]).toEqual(expect.objectContaining({ categoriaId: 'cat-1', erro: null, estimativa: expect.objectContaining({ total: 10, quoteId: 'q-1' }) }));
    expect(res.data[1].estimativa).toEqual(expect.objectContaining({ total: 15, quoteId: 'q-2' }));
    expect(corridas.estimarCorrida).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A', passageiroId: 'pass-1', categoriaId: 'cat-2' }));
    expect(cotacoes.emitir).toHaveBeenCalledWith(expect.objectContaining({ entrada: expect.objectContaining({ categoriaId: 'cat-2' }) }));
    expect(cotacoes.emitir.mock.calls[0][0].entrada).not.toHaveProperty('categoriaIds');
  });

  it('categoria recusada vira `erro` só na linha dela (as demais continuam)', async () => {
    corridas.estimarCorrida.mockImplementation(async (p: any) => {
      if (p.categoriaId === 'cat-2') throw new ConflictException({ message: 'Embarque não permitido nesta região', code: 'GEOFENCE_BLOQUEADA' });
      return { total: 10 };
    });
    const res = await controller.estimarLote(corpo(['cat-1', 'cat-2']), passageiro);
    expect(res.data[0].erro).toBeNull();
    expect(res.data[1]).toEqual({ categoriaId: 'cat-2', estimativa: null, erro: { status: 409, code: 'GEOFENCE_BLOQUEADA', mensagem: 'Embarque não permitido nesta região' }, etaMotorista: null });
  });

  it('fora da área (422) derruba o lote inteiro — vale para todas as categorias', async () => {
    corridas.estimarCorrida.mockRejectedValue(new UnprocessableEntityException({ message: 'Fora da área', code: 'FORA_DA_AREA' }));
    await expect(controller.estimarLote(corpo(['cat-1', 'cat-2']), passageiro)).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(cotacoes.emitir).not.toHaveBeenCalled();
  });

  it('F2-07 — cada linha leva o ETA de CHEGADA do motorista da categoria (null = sem motorista por perto)', async () => {
    const eta = { minutos: 4, distanciaKm: 1.6, fonte: 'ESTIMATIVA_LINHA_RETA' };
    corridas.etaMotoristaPorCategoria.mockResolvedValue(new Map([['cat-1', eta], ['cat-2', null]]));
    const res = await controller.estimarLote(corpo(['cat-1', 'cat-2']), passageiro);
    expect(corridas.etaMotoristaPorCategoria).toHaveBeenCalledWith('tenant-A', { lat: -21.1, lng: -48.9 }, ['cat-1', 'cat-2']);
    expect(res.data[0].etaMotorista).toEqual(eta);
    expect(res.data[1].etaMotorista).toBeNull();
    // A duração da viagem continua na estimativa, separada do ETA de chegada.
    expect(res.data[0].estimativa?.tempoMin).toBe(8);
  });

  it('F2-07 — agendamento não calcula ETA de chegada (o motorista é buscado no horário marcado)', async () => {
    const res = await controller.estimarLote({ ...corpo(['cat-1']), agendadoPara: '2026-12-01T13:30:00.000Z' }, passageiro);
    expect(corridas.etaMotoristaPorCategoria).not.toHaveBeenCalled();
    expect(res.data[0].etaMotorista).toBeNull();
  });

  it('erro inesperado (não-HTTP) não é mascarado como indisponibilidade da categoria', async () => {
    corridas.estimarCorrida.mockRejectedValue(new Error('db down'));
    await expect(controller.estimarLote(corpo(['cat-1']), passageiro)).rejects.toThrow('db down');
  });
});
