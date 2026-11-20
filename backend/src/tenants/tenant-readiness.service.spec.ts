import { ConflictException } from '@nestjs/common';
import { TenantReadinessService } from './tenant-readiness.service';

// RN-036 — prontidão do tenant para produção (cadastro, login e corrida).
const tenantOk = { id: 't1', slug: 'franquia-x', status: 'ATIVO', city: 'Catanduva', state: 'SP', metodos: null };
const contagensOk = { categoriasComTarifa: 2, gatewaysAtivos: 1, contratos: 1, tiposDocumento: 3, modalidades: 2, fcm: 1 };

function montar(tenant: any, contagens: any) {
  const query = jest.fn()
    .mockResolvedValueOnce(tenant ? [tenant] : [])
    .mockResolvedValueOnce([contagens]);
  return new TenantReadinessService({ manager: { query } } as any);
}

describe('TenantReadinessService — RN-036', () => {
  it('tenant completo está pronto para passageiro e motorista', async () => {
    const r = await montar(tenantOk, contagensOk).avaliar('t1');
    expect(r.prontoPassageiro).toBe(true);
    expect(r.prontoMotorista).toBe(true);
  });

  it('sem contrato do motorista: passageiro pronto, motorista não', async () => {
    const r = await montar(tenantOk, { ...contagensOk, contratos: 0 }).avaliar('t1');
    expect(r.prontoPassageiro).toBe(true);
    expect(r.prontoMotorista).toBe(false);
  });

  it('sem tarifa configurada ninguém entra', async () => {
    const r = await montar(tenantOk, { ...contagensOk, categoriasComTarifa: 0 }).avaliar('t1');
    expect(r.prontoPassageiro).toBe(false);
    expect(r.prontoMotorista).toBe(false);
  });

  it('sem gateway ativo mas com dinheiro habilitado (ou métodos sem filtro) o passageiro pode', async () => {
    expect((await montar({ ...tenantOk, metodos: ['DINHEIRO', 'PIX'] }, { ...contagensOk, gatewaysAtivos: 0 }).avaliar('t1')).prontoPassageiro).toBe(true);
    expect((await montar(tenantOk, { ...contagensOk, gatewaysAtivos: 0 }).avaliar('t1')).prontoPassageiro).toBe(true);
    expect((await montar({ ...tenantOk, metodos: ['PIX'] }, { ...contagensOk, gatewaysAtivos: 0 }).avaliar('t1')).prontoPassageiro).toBe(false);
  });

  it('PENDENTE (não homologado) ou Holding nunca estão prontos', async () => {
    expect((await montar({ ...tenantOk, status: 'PENDENTE' }, contagensOk).avaliar('t1')).prontoPassageiro).toBe(false);
    expect((await montar({ ...tenantOk, slug: 'techdriver-holding' }, contagensOk).avaliar('t1')).prontoPassageiro).toBe(false);
  });

  it('FCM ausente é só recomendação (não bloqueia)', async () => {
    const r = await montar(tenantOk, { ...contagensOk, fcm: 0 }).avaliar('t1');
    expect(r.prontoPassageiro).toBe(true);
    expect(r.itens.find((i) => i.id === 'fcm')).toEqual(expect.objectContaining({ ok: false, bloqueiaPara: [] }));
  });

  it('assertPronto → 409 TENANT_NOT_PRODUCTION_READY com as pendências do público', async () => {
    const svc = montar(tenantOk, { ...contagensOk, contratos: 0, tiposDocumento: 0 });
    const err: any = await svc.assertPronto('t1', 'MOTORISTA').catch((e) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(err.getResponse()).toEqual(expect.objectContaining({
      code: 'TENANT_NOT_PRODUCTION_READY',
      details: { pendencias: ['contratoMotorista', 'tiposDocumento'] },
    }));
  });

  it('motorista bloqueado com passageiro liberado: mensagem diz que é o cadastro de motoristas (não a cidade)', async () => {
    const err: any = await montar(tenantOk, { ...contagensOk, contratos: 0 }).assertPronto('t1', 'MOTORISTA').catch((e) => e);
    expect(err.getResponse().message).toMatch(/cadastro de motoristas ainda não está liberado/);
    const err2: any = await montar(tenantOk, { ...contagensOk, categoriasComTarifa: 0 }).assertPronto('t1', 'MOTORISTA').catch((e) => e);
    expect(err2.getResponse().message).toMatch(/não está disponível nesta cidade/);
  });

  it('assertPronto passa quando pronto', async () => {
    await expect(montar(tenantOk, contagensOk).assertPronto('t1', 'PASSAGEIRO')).resolves.toBeUndefined();
  });
});
