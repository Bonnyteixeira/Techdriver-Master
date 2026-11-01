import { ConflictException, ForbiddenException } from '@nestjs/common';
import { PerfisService } from './perfis.service';
import { Role } from '../roles/roles.enum';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { User } from '../users/entities/user.entity';

// RN-075 / D8 — mesma conta com dois papéis; users.role = contexto ativo.
function montar(user: any, tem: { motorista?: any; passageiro?: boolean }) {
  const userRepo = { findOne: jest.fn().mockResolvedValue(user), update: jest.fn() };
  const motoristaRepo = { exists: jest.fn().mockResolvedValue(!!tem.motorista), findOne: jest.fn().mockResolvedValue(tem.motorista ?? null) };
  const passageiroRepo = { exists: jest.fn().mockResolvedValue(!!tem.passageiro), create: jest.fn((v) => v), save: jest.fn((v) => Promise.resolve(v)) };
  const repo = (e: any) => (e === User ? userRepo : e === Motorista ? motoristaRepo : e === Passageiro ? passageiroRepo : null);
  const manager = { getRepository: jest.fn(repo), query: jest.fn() };
  const dataSource: any = { getRepository: jest.fn(repo), transaction: jest.fn((cb: any) => cb(manager)) };
  const auth = { issueTokensForUser: jest.fn().mockResolvedValue({ access_token: 'a', refresh_token: 'r' }) };
  const audit = { log: jest.fn() };
  const legal = { validarAceites: jest.fn().mockResolvedValue([{ documentType: 'TERMOS_USO', versao: '1.0' }]), registrarAceites: jest.fn() };
  const readiness = { assertPronto: jest.fn().mockResolvedValue(undefined) };
  const svc = new PerfisService(dataSource, auth as any, audit as any, legal as any, readiness as any);
  return { svc, userRepo, passageiroRepo, manager, auth, legal, readiness };
}

const contaMotorista = { id: 'u1', email: 'm@x.com', role: Role.DRIVER, tenantId: 't1', perfisApp: [Role.DRIVER, Role.PASSENGER] };

describe('PerfisService — RN-075', () => {
  it('lista só os perfis que têm entidade (motorista/passageiro com o mesmo userId)', async () => {
    const { svc } = montar(contaMotorista, { motorista: { id: 'm1' }, passageiro: false });
    await expect(svc.listar('u1')).resolves.toEqual({ ativo: Role.DRIVER, disponiveis: [Role.DRIVER], podeCriarPassageiro: true, podeCriarMotorista: false });
  });

  it('troca para um perfil que a conta possui: grava o papel ativo e reemite tokens com o novo papel', async () => {
    const { svc, userRepo, auth, readiness } = montar(contaMotorista, { motorista: { id: 'm1' }, passageiro: true });
    const r = await svc.trocar('u1', Role.PASSENGER);
    expect(userRepo.update).toHaveBeenCalledWith('u1', { role: Role.PASSENGER });
    expect(auth.issueTokensForUser).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1', role: Role.PASSENGER }));
    expect(readiness.assertPronto).toHaveBeenCalledWith('t1', 'PASSAGEIRO');
    expect(r.user.role).toBe(Role.PASSENGER);
  });

  it('não troca para perfil que a conta não possui (sem entidade) → 403', async () => {
    const { svc, userRepo } = montar(contaMotorista, { motorista: { id: 'm1' }, passageiro: false });
    await expect(svc.trocar('u1', Role.PASSENGER)).rejects.toThrow(ForbiddenException);
    expect(userRepo.update).not.toHaveBeenCalled();
  });

  it('papel fora do app (ex.: TENANT_ADMIN) nunca é aceito', async () => {
    const { svc } = montar(contaMotorista, { motorista: { id: 'm1' }, passageiro: true });
    await expect(svc.trocar('u1', Role.TENANT_ADMIN)).rejects.toThrow('Perfil inválido');
  });

  it('motorista cria perfil de passageiro: valida termos de passageiro, cria Passageiro no mesmo tenant e adiciona o perfil', async () => {
    const { svc, passageiroRepo, legal, manager } = montar({ ...contaMotorista, perfisApp: [Role.DRIVER] }, {
      motorista: { id: 'm1', name: 'Ana', phone: '11999999999', cpf: '52998224725', birthDate: new Date('1990-01-01') }, passageiro: false,
    });
    await svc.criarPerfilPassageiro('u1', [{ documentType: 'TERMOS_USO', versao: '1.0' }]);
    expect(legal.validarAceites).toHaveBeenCalledWith('PASSAGEIRO', [{ documentType: 'TERMOS_USO', versao: '1.0' }], manager);
    expect(passageiroRepo.save).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1', tenantId: 't1', cpf: '52998224725' }));
    expect(manager.query).toHaveBeenCalledWith(expect.stringContaining('perfis_app'), ['u1', Role.PASSENGER]);
  });

  it('conta que já tem perfil de passageiro → 409', async () => {
    const { svc } = montar(contaMotorista, { motorista: { id: 'm1' }, passageiro: true });
    await expect(svc.criarPerfilPassageiro('u1', [])).rejects.toThrow(ConflictException);
  });
});
