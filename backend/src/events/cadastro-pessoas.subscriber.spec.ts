import { CadastroPessoasSubscriber } from './cadastro-pessoas.subscriber';
import { EventsGateway, SALA_MATRIZ_OPS } from './events.gateway';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Veiculo } from '../veiculos/entities/veiculo.entity';
import { Tenant } from '../tenants/entities/tenant.entity';

describe('CadastroPessoasSubscriber (aviso de novo cadastro às listagens do painel)', () => {
  const gateway = { notificarNovoCadastro: jest.fn() } as unknown as EventsGateway & { notificarNovoCadastro: jest.Mock };
  const dataSource = { subscribers: [] as unknown[] };
  let sub: CadastroPessoasSubscriber;

  const insert = (target: unknown, entity: unknown, qr: Record<string, unknown> | undefined) =>
    ({ metadata: { target }, entity, queryRunner: qr }) as any;

  beforeEach(() => {
    jest.clearAllMocks();
    dataSource.subscribers.length = 0;
    sub = new CadastroPessoasSubscriber(dataSource as any, gateway);
  });

  it('se registra no DataSource', () => {
    expect(dataSource.subscribers).toContain(sub);
  });

  it('dentro de transação: só avisa depois do commit (nunca antes do registro existir)', () => {
    const qr = { isTransactionActive: true, data: {} };
    sub.afterInsert(insert(Motorista, { id: 'm1', tenantId: 't1' }, qr));
    expect(gateway.notificarNovoCadastro).not.toHaveBeenCalled();
    sub.afterTransactionCommit({ queryRunner: qr } as any);
    expect(gateway.notificarNovoCadastro).toHaveBeenCalledWith('MOTORISTA', 'm1', 't1');
    // não reemite num commit seguinte do mesmo queryRunner
    sub.afterTransactionCommit({ queryRunner: qr } as any);
    expect(gateway.notificarNovoCadastro).toHaveBeenCalledTimes(1);
  });

  it('rollback descarta o aviso (cadastro desfeito)', () => {
    const qr = { isTransactionActive: true, data: {} };
    sub.afterInsert(insert(Passageiro, { id: 'p1', tenantId: 't1' }, qr));
    sub.afterTransactionRollback({ queryRunner: qr } as any);
    sub.afterTransactionCommit({ queryRunner: qr } as any);
    expect(gateway.notificarNovoCadastro).not.toHaveBeenCalled();
  });

  it('fora de transação: avisa na hora', () => {
    sub.afterInsert(insert(Passageiro, { id: 'p2', tenantId: null }, { isTransactionActive: false }));
    expect(gateway.notificarNovoCadastro).toHaveBeenCalledWith('PASSAGEIRO', 'p2', null);
  });

  it('operação nova (tenant) avisa só a Matriz — tenantId nulo, mesmo dentro da transação do wizard', () => {
    const qr = { isTransactionActive: true, data: {} };
    sub.afterInsert(insert(Tenant, { id: 'ten1', tenantId: 'qualquer' }, qr));
    sub.afterTransactionCommit({ queryRunner: qr } as any);
    expect(gateway.notificarNovoCadastro).toHaveBeenCalledWith('OPERACAO', 'ten1', null);
  });

  it('ignora outras entidades', () => {
    sub.afterInsert(insert(Veiculo, { id: 'v1', tenantId: 't1' }, { isTransactionActive: false }));
    expect(gateway.notificarNovoCadastro).not.toHaveBeenCalled();
  });

  it('falha no socket nunca derruba o cadastro', () => {
    gateway.notificarNovoCadastro.mockImplementationOnce(() => { throw new Error('socket fora'); });
    expect(() => sub.afterInsert(insert(Motorista, { id: 'm2', tenantId: 't1' }, undefined))).not.toThrow();
  });
});

describe('EventsGateway.notificarNovoCadastro', () => {
  const montar = () => {
    const emit = jest.fn();
    const to = jest.fn(() => ({ emit }));
    const gw = Object.create(EventsGateway.prototype) as EventsGateway;
    (gw as any).server = { to };
    return { gw, to, emit };
  };

  it('vai para a sala ops da franquia e para a da Matriz, só com ids (sem dado pessoal)', () => {
    const { gw, to, emit } = montar();
    gw.notificarNovoCadastro('MOTORISTA', 'm1', 't1');
    expect(to).toHaveBeenCalledWith([SALA_MATRIZ_OPS, 'tenant:t1:ops']);
    const payload = emit.mock.calls[0][1];
    expect(emit.mock.calls[0][0]).toBe('cadastro.novo');
    expect(Object.keys(payload).sort()).toEqual(['id', 'tenantId', 'timestamp', 'tipo']);
  });

  it('sem tenant: só a sala da Matriz (nunca broadcast global)', () => {
    const { gw, to } = montar();
    gw.notificarNovoCadastro('PASSAGEIRO', 'p1', null);
    expect(to).toHaveBeenCalledWith([SALA_MATRIZ_OPS]);
  });

  it('gateway sem servidor (boot/testes) não lança', () => {
    const gw = Object.create(EventsGateway.prototype) as EventsGateway;
    expect(() => gw.notificarNovoCadastro('MOTORISTA', 'm1', 't1')).not.toThrow();
  });
});
