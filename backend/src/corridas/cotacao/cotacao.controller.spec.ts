import { ForbiddenException } from '@nestjs/common';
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
