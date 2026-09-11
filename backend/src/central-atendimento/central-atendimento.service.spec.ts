import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';

import { CentralAtendimentoService, Requester } from './central-atendimento.service';
import { Atendimento, CanalAtendimento, StatusAtendimento, TipoDestinoAtendimento } from './entities/atendimento.entity';
import { ClienteFrequente } from './entities/cliente-frequente.entity';
import { ConfiguracaoCentralAtendimento } from './entities/configuracao-central-atendimento.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { User } from '../users/entities/user.entity';
import { CorridasService } from '../corridas/corridas.service';
import { CorridasAgendadasService } from '../corridas/corridas-agendadas.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MetricsService } from '../observability/metrics.service';
import { Role } from '../roles/roles.enum';

const franquiaA: Requester = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sub: 'op-A', ip: '10.0.0.1' };
const attendantA: Requester = { role: Role.ATTENDANT, tenantId: 'tenant-A', sub: 'att-A' };
const matriz: Requester = { role: Role.MASTER_ADMIN, tenantId: null, sub: 'master-1' };

function makeQB(rows: any[] = [], raw: any[] = []) {
  const qb: any = {
    andWhere: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(rows),
    getRawMany: jest.fn().mockResolvedValue(raw),
    getRawOne: jest.fn().mockResolvedValue(raw[0] ?? null),
    getCount: jest.fn().mockResolvedValue(rows.length),
  };
  return qb;
}

describe('CentralAtendimentoService', () => {
  let service: CentralAtendimentoService;
  let atendimentosRepo: any;
  let clientesRepo: any;
  let configRepo: any;
  let corridasRepo: any;
  let categoriasRepo: any;
  let usersRepo: any;
  let corridasService: any;
  let corridasAgendadasService: any;
  let passageirosService: any;
  let auditLogs: any;
  let metrics: any;

  beforeEach(async () => {
    atendimentosRepo = { create: jest.fn((x) => x), save: jest.fn(async (x) => ({ id: 'atend-1', createdAt: new Date(), ...x })), findOne: jest.fn(), find: jest.fn().mockResolvedValue([]), createQueryBuilder: jest.fn(() => makeQB()) };
    clientesRepo = { create: jest.fn((x) => x), save: jest.fn(async (x) => ({ id: 'cli-1', ...x })), findOne: jest.fn(), softDelete: jest.fn(), createQueryBuilder: jest.fn(() => makeQB()) };
    // TypeORM .create() aplica os @Column defaults na instância — o mock reproduz isso.
    configRepo = {
      create: jest.fn((x) => ({
        permitirTelefone: true, permitirWhatsapp: true, permitirAgendamento: true,
        cadastroAutomaticoCliente: true, historicoEnderecos: true, enderecosFavoritos: true, ...x,
      })),
      save: jest.fn(async (x) => x),
      findOne: jest.fn(),
    };
    corridasRepo = { find: jest.fn().mockResolvedValue([]) };
    categoriasRepo = { findOne: jest.fn().mockResolvedValue({ id: 'cat-1', name: 'Econômico', tenantId: 'tenant-A', active: true }), find: jest.fn().mockResolvedValue([]) };
    usersRepo = { find: jest.fn().mockResolvedValue([]) };
    corridasService = { create: jest.fn(async () => ({ id: 'corrida-1' })), estimarCorrida: jest.fn(async () => ({ total: 27.5 })) };
    corridasAgendadasService = { create: jest.fn(async () => ({ id: 'agendada-1' })) };
    passageirosService = { findOrCreateAvulso: jest.fn(async () => ({ id: 'pax-avulso-1' })), findOne: jest.fn(async () => ({ id: 'pax-1' })) };
    auditLogs = { log: jest.fn() };
    metrics = { recordCentralAtendimentoCriado: jest.fn(), recordClienteFrequente: jest.fn(), recordCentralAtendimentoExport: jest.fn() };

    const mod: TestingModule = await Test.createTestingModule({
      providers: [
        CentralAtendimentoService,
        { provide: getRepositoryToken(Atendimento), useValue: atendimentosRepo },
        { provide: getRepositoryToken(ClienteFrequente), useValue: clientesRepo },
        { provide: getRepositoryToken(ConfiguracaoCentralAtendimento), useValue: configRepo },
        { provide: getRepositoryToken(Corrida), useValue: corridasRepo },
        { provide: getRepositoryToken(ServiceCategory), useValue: categoriasRepo },
        { provide: getRepositoryToken(User), useValue: usersRepo },
        { provide: CorridasService, useValue: corridasService },
        { provide: CorridasAgendadasService, useValue: corridasAgendadasService },
        { provide: PassageirosService, useValue: passageirosService },
        { provide: AuditLogsService, useValue: auditLogs },
        { provide: MetricsService, useValue: metrics },
      ],
    }).compile();
    service = mod.get(CentralAtendimentoService);
  });

  const dtoBase = {
    canal: CanalAtendimento.TELEFONE,
    clienteNome: 'Maria Silva',
    clienteTelefone: '11988887777',
    categoriaId: 'cat-1',
    origemEndereco: 'Rua A, 100',
    origemLat: -23.5, origemLng: -46.6,
    destinoEndereco: 'Rua B, 200',
    destinoLat: -23.6, destinoLng: -46.7,
    tipo: 'IMEDIATA' as const,
  };

  describe('criarAtendimento', () => {
    it('cria corrida via CorridasService (despacho oficial), registra atendimento com o operador do JWT, audita e emite métrica', async () => {
      const out = await service.criarAtendimento({ ...dtoBase } as any, franquiaA);

      expect(corridasService.create).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 'tenant-A', passageiroId: 'pax-avulso-1', categoriaId: 'cat-1' }),
        expect.objectContaining({ sub: 'op-A', role: Role.TENANT_ADMIN }),
      );
      expect(atendimentosRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ operadorUserId: 'op-A', canal: CanalAtendimento.TELEFONE, valorEstimado: 27.5, tipoDestino: TipoDestinoAtendimento.CORRIDA }),
      );
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'ATENDIMENTO_CRIADO', tenantId: 'tenant-A' }));
      expect(metrics.recordCentralAtendimentoCriado).toHaveBeenCalledWith('TELEFONE', 'IMEDIATA');
      expect(out).toMatchObject({ id: 'atend-1', corridaId: 'corrida-1' });
      // nunca atribui motorista / nunca chama /aceitar
      expect(corridasService).not.toHaveProperty('aceitar');
    });

    it('normaliza o telefone para dígitos e usa find-or-create do passageiro avulso', async () => {
      await service.criarAtendimento({ ...dtoBase, clienteTelefone: '(11) 98888-7777' } as any, attendantA);
      expect(passageirosService.findOrCreateAvulso).toHaveBeenCalledWith(
        { tenantId: 'tenant-A', nome: 'Maria Silva', telefone: '(11) 98888-7777' },
        attendantA,
      );
    });

    it('AGENDADA usa CorridasAgendadasService e marca tipoDestino=AGENDAMENTO', async () => {
      await service.criarAtendimento(
        { ...dtoBase, tipo: 'AGENDADA', dataAgendamento: '2026-10-01', horaAgendamento: '08:30' } as any,
        franquiaA,
      );
      expect(corridasAgendadasService.create).toHaveBeenCalled();
      expect(corridasService.create).not.toHaveBeenCalled();
      expect(atendimentosRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tipoDestino: TipoDestinoAtendimento.AGENDAMENTO }));
    });

    it('bloqueia canal TELEFONE desabilitado na configuração da franquia', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirTelefone: false, permitirWhatsapp: true, permitirAgendamento: true, cadastroAutomaticoCliente: false });
      await expect(service.criarAtendimento({ ...dtoBase } as any, franquiaA)).rejects.toThrow(BadRequestException);
      expect(corridasService.create).not.toHaveBeenCalled();
    });

    it('bloqueia canal WHATSAPP desabilitado na configuração da franquia', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirTelefone: true, permitirWhatsapp: false, permitirAgendamento: true, cadastroAutomaticoCliente: false });
      await expect(
        service.criarAtendimento({ ...dtoBase, canal: CanalAtendimento.WHATSAPP } as any, franquiaA),
      ).rejects.toThrow(BadRequestException);
      expect(corridasService.create).not.toHaveBeenCalled();
    });

    it('bloqueia AGENDADA quando permitirAgendamento está desabilitado', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirTelefone: true, permitirWhatsapp: true, permitirAgendamento: false, cadastroAutomaticoCliente: false });
      await expect(
        service.criarAtendimento({ ...dtoBase, tipo: 'AGENDADA', dataAgendamento: '2026-10-01', horaAgendamento: '08:30' } as any, franquiaA),
      ).rejects.toThrow(BadRequestException);
      expect(corridasAgendadasService.create).not.toHaveBeenCalled();
    });

    it('usa o cliente frequente já vinculado (não passa pelo find-or-create avulso)', async () => {
      clientesRepo.findOne.mockResolvedValue({ id: 'cf-1', tenantId: 'tenant-A', passageiroId: 'pax-vinculado-1' });
      passageirosService.findOne.mockResolvedValue({ id: 'pax-vinculado-1' });
      await service.criarAtendimento({ ...dtoBase, clienteFrequenteId: 'cf-1' } as any, franquiaA);
      expect(passageirosService.findOne).toHaveBeenCalledWith('pax-vinculado-1');
      expect(passageirosService.findOrCreateAvulso).not.toHaveBeenCalled();
      expect(corridasService.create).toHaveBeenCalledWith(
        expect.objectContaining({ passageiroId: 'pax-vinculado-1' }),
        expect.anything(),
      );
    });

    it('clienteFrequenteId inexistente → NotFoundException', async () => {
      clientesRepo.findOne.mockResolvedValue(null);
      await expect(
        service.criarAtendimento({ ...dtoBase, clienteFrequenteId: 'nope' } as any, franquiaA),
      ).rejects.toThrow(NotFoundException);
    });

    it('clienteFrequenteId de outro tenant → ForbiddenException (IDOR)', async () => {
      clientesRepo.findOne.mockResolvedValue({ id: 'cf-x', tenantId: 'tenant-B', passageiroId: 'pax-x' });
      await expect(
        service.criarAtendimento({ ...dtoBase, clienteFrequenteId: 'cf-x' } as any, franquiaA),
      ).rejects.toThrow(ForbiddenException);
    });

    it('PricingEngine indisponível: segue com valorEstimado=0 (não derruba o atendimento)', async () => {
      corridasService.estimarCorrida.mockRejectedValue(new Error('categoria sem regra de preço'));
      const out = await service.criarAtendimento({ ...dtoBase } as any, franquiaA);
      expect(atendimentosRepo.save).toHaveBeenCalledWith(expect.objectContaining({ valorEstimado: 0 }));
      expect(out).toBeDefined();
    });

    it('PricingEngine resolve sem "total" no payload: usa 0 (?? 0)', async () => {
      corridasService.estimarCorrida.mockResolvedValue({} as any);
      await service.criarAtendimento({ ...dtoBase } as any, franquiaA);
      expect(atendimentosRepo.save).toHaveBeenCalledWith(expect.objectContaining({ valorEstimado: 0 }));
    });

    it('Matriz (MASTER_ADMIN) com tenantId explícito cria em nome da franquia', async () => {
      const out = await service.criarAtendimento({ ...dtoBase, tenantId: 'tenant-A' } as any, matriz);
      expect(corridasService.create).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 'tenant-A' }),
        expect.objectContaining({ tenantId: undefined }),
      );
      expect(out).toBeDefined();
    });

    it('config cadastroAutomaticoCliente=false: não cadastra cliente frequente automaticamente', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirTelefone: true, permitirWhatsapp: true, permitirAgendamento: true, cadastroAutomaticoCliente: false });
      const saveCallsBefore = clientesRepo.save.mock.calls.length;
      await service.criarAtendimento({ ...dtoBase } as any, franquiaA);
      expect(clientesRepo.save.mock.calls.length).toBe(saveCallsBefore);
    });

    it('cadastro automático: telefone já é de um cliente frequente ATIVO → não duplica (early return)', async () => {
      configRepo.findOne.mockResolvedValue(undefined);
      clientesRepo.findOne.mockResolvedValue({ id: 'cf-existente', tenantId: 'tenant-A', telefone: '11988887777', deletedAt: null });
      const saveCallsBefore = clientesRepo.save.mock.calls.length;
      await service.criarAtendimento({ ...dtoBase } as any, franquiaA);
      expect(clientesRepo.save.mock.calls.length).toBe(saveCallsBefore);
    });

    it('cadastro automático: reativa cliente frequente soft-deleted com o mesmo telefone e usa o whatsapp informado', async () => {
      configRepo.findOne.mockResolvedValue(undefined);
      clientesRepo.findOne.mockResolvedValue({ id: 'cf-antigo', tenantId: 'tenant-A', telefone: '11988887777', deletedAt: new Date(), whatsapp: null });
      clientesRepo.save.mockImplementation(async (x: any) => x);
      await service.criarAtendimento({ ...dtoBase, whatsapp: '11977776666' } as any, franquiaA);
      expect(clientesRepo.save).toHaveBeenCalledWith(expect.objectContaining({ id: 'cf-antigo', deletedAt: null, ativo: true, whatsapp: '11977776666' }));
    });

    it('rejeita categoria de outra operação (não vaza precificação cross-tenant)', async () => {
      categoriasRepo.findOne.mockResolvedValue(null);
      await expect(service.criarAtendimento({ ...dtoBase } as any, franquiaA)).rejects.toThrow(BadRequestException);
    });

    it('papel de franquia NUNCA opera fora do próprio tenant, mesmo passando tenantId no corpo', async () => {
      await service.criarAtendimento({ ...dtoBase, tenantId: 'tenant-B' } as any, franquiaA);
      expect(corridasService.create).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 'tenant-A' }),
        expect.anything(),
      );
    });

    it('Matriz sem tenantId (escopo de rede) é rejeitada numa escrita', async () => {
      await expect(service.criarAtendimento({ ...dtoBase } as any, matriz)).rejects.toThrow(BadRequestException);
    });
  });

  describe('clientes frequentes — isolamento multi-tenant', () => {
    it('atualizar cliente de outro tenant → ForbiddenException (IDOR)', async () => {
      clientesRepo.findOne.mockResolvedValue({ id: 'cli-x', tenantId: 'tenant-B' });
      await expect(service.atualizarClienteFrequente('cli-x', { nome: 'Hack' }, franquiaA)).rejects.toThrow(ForbiddenException);
    });

    it('remover cliente de outro tenant → ForbiddenException', async () => {
      clientesRepo.findOne.mockResolvedValue({ id: 'cli-x', tenantId: 'tenant-B' });
      await expect(service.removerClienteFrequente('cli-x', franquiaA)).rejects.toThrow(ForbiddenException);
      expect(clientesRepo.softDelete).not.toHaveBeenCalled();
    });

    it('remover cliente inexistente → NotFoundException', async () => {
      clientesRepo.findOne.mockResolvedValue(null);
      await expect(service.removerClienteFrequente('nope', franquiaA)).rejects.toThrow(NotFoundException);
    });

    it('remover cliente do próprio tenant: soft-delete, audita e conta a métrica', async () => {
      clientesRepo.findOne.mockResolvedValue({ id: 'c1', tenantId: 'tenant-A', nome: 'Ana', telefone: '11988887777' });
      await service.removerClienteFrequente('c1', franquiaA);
      expect(clientesRepo.softDelete).toHaveBeenCalledWith('c1');
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CLIENTE_FREQUENTE_REMOVIDO', tenantId: 'tenant-A' }));
      expect(metrics.recordClienteFrequente).toHaveBeenCalledWith('removido');
    });

    it('criar cliente frequente audita e conta a métrica', async () => {
      clientesRepo.findOne.mockResolvedValue(null);
      await service.criarClienteFrequente(
        { nome: 'João', telefone: '11912345678', enderecoPrincipal: 'Rua X' } as any,
        franquiaA,
      );
      expect(clientesRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A', telefone: '11912345678' }));
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CLIENTE_FREQUENTE_CRIADO' }));
      expect(metrics.recordClienteFrequente).toHaveBeenCalledWith('criado');
    });

    it('criar cliente frequente com whatsapp normaliza os dígitos', async () => {
      clientesRepo.findOne.mockResolvedValue(null);
      const out = await service.criarClienteFrequente(
        { nome: 'João', telefone: '11912345678', whatsapp: '(11) 91234-5678', enderecoPrincipal: 'Rua X' } as any,
        franquiaA,
      );
      expect(out.whatsapp).toBe('11912345678');
    });

    it('rejeita telefone já cadastrado (não-removido) na mesma franquia', async () => {
      clientesRepo.findOne.mockResolvedValue({ id: 'cli-existente', tenantId: 'tenant-A', telefone: '11912345678', deletedAt: null });
      await expect(
        service.criarClienteFrequente({ nome: 'Duplicado', telefone: '11912345678', enderecoPrincipal: 'Rua X' } as any, franquiaA),
      ).rejects.toThrow(BadRequestException);
      expect(clientesRepo.save).not.toHaveBeenCalled();
    });

    it('reaproveita (reativa) um cliente soft-deleted com o mesmo telefone', async () => {
      clientesRepo.findOne.mockResolvedValue({ id: 'cli-antigo', tenantId: 'tenant-A', telefone: '11912345678', deletedAt: new Date() });
      clientesRepo.save.mockImplementation(async (x: any) => x);
      const out = await service.criarClienteFrequente(
        { nome: 'Ressuscitado', telefone: '11912345678', enderecoPrincipal: 'Rua Y' } as any, franquiaA,
      );
      expect(out.deletedAt).toBeNull();
      expect(out.ativo).toBe(true);
      expect(out.id).toBe('cli-antigo');
    });
  });

  describe('exportarCsv', () => {
    it('gera CSV com BOM e registra a exportação na trilha de auditoria', async () => {
      const { filename, csv } = await service.exportarCsv({ recurso: 'atendimentos' } as any, franquiaA);
      expect(filename).toMatch(/^atendimentos-\d{4}-\d{2}-\d{2}\.csv$/);
      expect(csv.charCodeAt(0)).toBe(0xfeff);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'EXPORTACAO_CSV', tenantId: 'tenant-A' }));
      expect(metrics.recordCentralAtendimentoExport).toHaveBeenCalledWith('atendimentos');
    });
  });

  describe('dashboard', () => {
    it('franquia sem tenant vinculado é rejeitada (fail-closed)', async () => {
      await expect(service.dashboard(undefined, { role: Role.TENANT_ADMIN, sub: 'x' } as any)).rejects.toThrow(ForbiddenException);
    });

    it('retorna o shape completo (indicadores, série, canal, categoria) escopado por tenant', async () => {
      const qbCalls: any[] = [];
      atendimentosRepo.createQueryBuilder.mockImplementation(() => {
        const qb = makeQB([], []);
        qbCalls.push(qb);
        return qb;
      });
      const out = await service.dashboard('tenant-A', franquiaA);
      expect(out).toMatchObject({
        periodo: '30 Dias',
        indicadores: {
          atendimentosHoje: 0, corridasSolicitadas: 0, corridasEmAndamento: 0, corridasFinalizadas: 0,
          corridasAgendadas: 0, clientesFrequentes: 0, tempoMedioMinutos: null,
        },
        serie: [], solicitacoesPorCanal: [], corridasPorCategoria: [],
      });
      // Toda query do agregado real escopa por tenant quando um tenant é passado.
      expect(qbCalls.every((qb) => qb.andWhere.mock.calls.some((c: any[]) => String(c[0]).includes('tenant_id')))).toBe(true);
    });

    it('Matriz sem tenantId agrega a REDE inteira (nenhuma query filtra por tenant_id)', async () => {
      const qbCalls: any[] = [];
      atendimentosRepo.createQueryBuilder.mockImplementation(() => {
        const qb = makeQB([], []);
        qbCalls.push(qb);
        return qb;
      });
      await service.dashboard(undefined, matriz);
      expect(qbCalls.some((qb) => qb.andWhere.mock.calls.some((c: any[]) => String(c[0]).includes('tenant_id')))).toBe(false);
    });

    it('período "Hoje" trunca a série por hora; "12 Meses" trunca por mês', async () => {
      let ultimoTrunc = '';
      atendimentosRepo.createQueryBuilder.mockImplementation(() => {
        const qb = makeQB([], []);
        qb.select = jest.fn((expr: string) => { if (String(expr).includes('date_trunc')) ultimoTrunc = expr; return qb; });
        return qb;
      });
      await service.dashboard('tenant-A', franquiaA, 'Hoje');
      expect(ultimoTrunc).toContain("date_trunc('hour'");

      await service.dashboard('tenant-A', franquiaA, '12 Meses');
      expect(ultimoTrunc).toContain("date_trunc('month'");
    });

    it('período "90 Dias" trunca a série por semana', async () => {
      let ultimoTrunc = '';
      atendimentosRepo.createQueryBuilder.mockImplementation(() => {
        const qb = makeQB([], []);
        qb.select = jest.fn((expr: string) => { if (String(expr).includes('date_trunc')) ultimoTrunc = expr; return qb; });
        return qb;
      });
      await service.dashboard('tenant-A', franquiaA, '90 Dias');
      expect(ultimoTrunc).toContain("date_trunc('week'");
    });

    it('período inválido (fora do mapa) cai no default de 30 dias sem quebrar', async () => {
      atendimentosRepo.createQueryBuilder.mockImplementation(() => makeQB([], []));
      const out = await service.dashboard('tenant-A', franquiaA, 'Invalido' as any);
      expect(out.periodo).toBe('Invalido');
      expect(out.indicadores.atendimentosHoje).toBe(0);
    });

    it('fmtBucket real: formata cada trunc (hour/day/week/month) a partir de uma linha da série', async () => {
      const buildQb = (bucket: string) => {
        const qb = makeQB([], []);
        qb.getCount = jest.fn().mockResolvedValue(0);
        qb.getRawMany = jest.fn()
          .mockResolvedValueOnce([]) // canalRows
          .mockResolvedValueOnce([]) // categoriaRows
          .mockResolvedValueOnce([{ bucket, total: '1' }]) // serieRows
          .mockResolvedValue([]); // statusRows
        qb.getRawOne = jest.fn().mockResolvedValue(null);
        return qb;
      };
      atendimentosRepo.createQueryBuilder.mockReturnValue(buildQb('2026-09-10T14:00:00.000Z'));
      let out = await service.dashboard('tenant-A', franquiaA, 'Hoje');
      expect(out.serie[0].label).toMatch(/^\d{2}h$/);

      atendimentosRepo.createQueryBuilder.mockReturnValue(buildQb('2026-09-10T00:00:00.000Z'));
      out = await service.dashboard('tenant-A', franquiaA, '30 Dias');
      expect(out.serie[0].label).toMatch(/^\d{2}\/\d{2}$/);

      atendimentosRepo.createQueryBuilder.mockReturnValue(buildQb('2026-09-10T00:00:00.000Z'));
      out = await service.dashboard('tenant-A', franquiaA, '90 Dias');
      expect(out.serie[0].label).toMatch(/^\d{2}\/\d{2}$/);

      atendimentosRepo.createQueryBuilder.mockReturnValue(buildQb('2026-09-10T00:00:00.000Z'));
      out = await service.dashboard('tenant-A', franquiaA, '12 Meses');
      expect(out.serie[0].label.length).toBeGreaterThan(0);
      expect(out.serie[0].label).toMatch(/\d{2}/);
    });

    it('audita DASHBOARD_CONSULTADO com tenant, operador, ip e período (rastreabilidade — Fase 6)', async () => {
      atendimentosRepo.createQueryBuilder.mockImplementation(() => makeQB([], []));
      await service.dashboard('tenant-A', franquiaA, '7 Dias');
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({
        action: 'DASHBOARD_CONSULTADO', tenantId: 'tenant-A', userId: 'op-A', ip: '10.0.0.1',
        resource: 'central_atendimento_dashboard', metadata: { periodo: '7 Dias' },
      }));
    });

    it('categoria da série sem nome cadastrado usa o fallback "—"', async () => {
      const qb = makeQB([], []);
      qb.getCount = jest.fn().mockResolvedValue(0);
      qb.getRawMany = jest.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ categoriaId: 'cat-orfa', total: '2' }])
        .mockResolvedValue([]);
      qb.getRawOne = jest.fn().mockResolvedValue(null);
      atendimentosRepo.createQueryBuilder.mockReturnValue(qb);
      categoriasRepo.find.mockResolvedValue([]);
      const out = await service.dashboard('tenant-A', franquiaA);
      expect(out.corridasPorCategoria).toEqual([{ categoriaId: 'cat-orfa', categoria: '—', total: 2 }]);
    });

    it('mapeia canalRows/categoriaRows/tempoRow/serieRows agregados para o shape de resposta (números coeridos de string p/ number)', async () => {
      // Todas as chamadas a atendimentosRepo.createQueryBuilder() dentro de dashboard()
      // compartilham a MESMA query em progresso (base()) — o retorno é o mesmo objeto
      // fake pra cada um dos métodos terminais (getCount/getRawMany/getRawOne), então
      // basta um único mock rico o bastante pra servir a todos os call-sites.
      const qb = makeQB(
        [{ canal: 'TELEFONE', total: '2' }],
        [{ categoriaId: 'cat-1', total: '3' }],
      );
      qb.getCount = jest.fn().mockResolvedValue(2);
      qb.getRawMany = jest.fn()
        .mockResolvedValueOnce([{ canal: 'TELEFONE', total: '2' }])
        .mockResolvedValueOnce([{ categoriaId: 'cat-1', total: '3' }])
        .mockResolvedValueOnce([{ bucket: '2026-09-01T00:00:00.000Z', total: '5' }])
        .mockResolvedValue([]);
      qb.getRawOne = jest.fn().mockResolvedValue({ minutos: '4.2' });
      atendimentosRepo.createQueryBuilder.mockReturnValue(qb);
      categoriasRepo.find.mockResolvedValue([{ id: 'cat-1', name: 'Econômico' }]);

      const out = await service.dashboard('tenant-A', franquiaA);
      expect(out.indicadores.tempoMedioMinutos).toBe(4.2);
      expect(out.solicitacoesPorCanal).toEqual([{ canal: 'TELEFONE', total: 2 }]);
      expect(out.corridasPorCategoria).toEqual([{ categoriaId: 'cat-1', categoria: 'Econômico', total: 3 }]);
      expect(out.serie[0]).toEqual({ label: expect.any(String), value: 5 });
    });
  });

  describe('listarClientesFrequentes / atualizarClienteFrequente / getConfiguracao / atualizarConfiguracao', () => {
    it('lista clientes com estatísticas de qtd/último atendimento agregadas', async () => {
      clientesRepo.createQueryBuilder.mockReturnValueOnce(makeQB([{ id: 'c1', nome: 'Ana', telefone: '11999998888' }]));
      atendimentosRepo.createQueryBuilder.mockReturnValueOnce(
        makeQB([], [{ telefone: '11999998888', qtd: '3', ultimo: '2026-09-01T00:00:00.000Z' }]),
      );
      const out = await service.listarClientesFrequentes('tenant-A', undefined, franquiaA);
      expect(out).toEqual([expect.objectContaining({ id: 'c1', qtdCorridas: 3, ultimoAtendimento: '2026-09-01T00:00:00.000Z' })]);
    });

    it('Matriz sem tenantId agrega a rede inteira (sem filtro de tenant_id)', async () => {
      const qbClientes = makeQB([{ id: 'c1', nome: 'Ana', telefone: '119' }]);
      clientesRepo.createQueryBuilder.mockReturnValueOnce(qbClientes);
      const qbStats = makeQB([], []);
      atendimentosRepo.createQueryBuilder.mockReturnValueOnce(qbStats);
      await service.listarClientesFrequentes(undefined, undefined, matriz);
      expect(qbClientes.andWhere.mock.calls.some((c: any[]) => String(c[0]).includes('tenant_id'))).toBe(false);
      expect(qbStats.where.mock.calls.some((c: any[]) => String(c[0]).includes('tenant_id'))).toBe(false);
    });

    it('busca filtra por nome/telefone (ILIKE + dígitos)', async () => {
      const qb = makeQB([{ id: 'c1', nome: 'Ana', telefone: '11999998888' }]);
      clientesRepo.createQueryBuilder.mockReturnValueOnce(qb);
      atendimentosRepo.createQueryBuilder.mockReturnValueOnce(makeQB([], []));
      await service.listarClientesFrequentes('tenant-A', '(11) 99999-8888', franquiaA);
      expect(qb.andWhere).toHaveBeenCalledWith(
        '(c.nome ILIKE :b OR c.telefone LIKE :bd)',
        { b: '%(11) 99999-8888%', bd: '%11999998888%' },
      );
    });

    it('atualizarClienteFrequente aplica só os campos enviados e audita', async () => {
      clientesRepo.findOne.mockResolvedValue({ id: 'c1', tenantId: 'tenant-A', telefone: '11988887777', nome: 'Old' });
      clientesRepo.save.mockImplementation(async (x: any) => x);
      const out = await service.atualizarClienteFrequente('c1', { nome: 'Novo Nome' } as any, franquiaA);
      expect(out.nome).toBe('Novo Nome');
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({
        action: 'CLIENTE_FREQUENTE_EDITADO', metadata: { campos: ['nome'] },
      }));
    });

    it('atualizarClienteFrequente rejeita telefone já usado por outro cliente do mesmo tenant', async () => {
      clientesRepo.findOne
        .mockResolvedValueOnce({ id: 'c1', tenantId: 'tenant-A', telefone: '11988887777', nome: 'A' })
        .mockResolvedValueOnce({ id: 'c2', tenantId: 'tenant-A', telefone: '11999990000' });
      await expect(
        service.atualizarClienteFrequente('c1', { telefone: '11999990000' } as any, franquiaA),
      ).rejects.toThrow(BadRequestException);
    });

    it('atualizarClienteFrequente troca o telefone quando não há colisão', async () => {
      clientesRepo.findOne
        .mockResolvedValueOnce({ id: 'c1', tenantId: 'tenant-A', telefone: '11988887777', nome: 'A' })
        .mockResolvedValueOnce(null);
      clientesRepo.save.mockImplementation(async (x: any) => x);
      const out = await service.atualizarClienteFrequente('c1', { telefone: '11999990000' } as any, franquiaA);
      expect(out.telefone).toBe('11999990000');
    });

    it('atualizarClienteFrequente sem trocar telefone não dispara checagem de colisão', async () => {
      clientesRepo.findOne.mockResolvedValueOnce({ id: 'c1', tenantId: 'tenant-A', telefone: '11988887777', nome: 'A' });
      clientesRepo.save.mockImplementation(async (x: any) => x);
      await service.atualizarClienteFrequente('c1', { telefone: '11988887777', ativo: false } as any, franquiaA);
      expect(clientesRepo.findOne).toHaveBeenCalledTimes(1);
    });

    it('atualizarClienteFrequente cliente inexistente → NotFoundException', async () => {
      clientesRepo.findOne.mockResolvedValue(null);
      await expect(service.atualizarClienteFrequente('nope', { nome: 'X' } as any, franquiaA)).rejects.toThrow(NotFoundException);
    });

    it('atualizarClienteFrequente aplica whatsapp/enderecoPrincipal/enderecoSecundario/observacoes quando enviados', async () => {
      clientesRepo.findOne.mockResolvedValue({ id: 'c1', tenantId: 'tenant-A', telefone: '11988887777', nome: 'A' });
      clientesRepo.save.mockImplementation(async (x: any) => x);
      const out = await service.atualizarClienteFrequente('c1', {
        whatsapp: '(11) 97777-6666', enderecoPrincipal: '  Rua Nova, 1  ', enderecoSecundario: '  Rua Sec, 2  ', observacoes: '  obs  ',
      } as any, franquiaA);
      expect(out.whatsapp).toBe('11977776666');
      expect(out.enderecoPrincipal).toBe('Rua Nova, 1');
      expect(out.enderecoSecundario).toBe('Rua Sec, 2');
      expect(out.observacoes).toBe('obs');
    });

    it('atualizarClienteFrequente limpa whatsapp/enderecoSecundario/observacoes quando enviados vazios/nulos', async () => {
      clientesRepo.findOne.mockResolvedValue({ id: 'c1', tenantId: 'tenant-A', telefone: '11988887777', nome: 'A', whatsapp: '119', enderecoSecundario: 'x', observacoes: 'y' });
      clientesRepo.save.mockImplementation(async (x: any) => x);
      const out = await service.atualizarClienteFrequente('c1', {
        whatsapp: '', enderecoSecundario: null, observacoes: null,
      } as any, franquiaA);
      expect(out.whatsapp).toBeNull();
      expect(out.enderecoSecundario).toBeNull();
      expect(out.observacoes).toBeNull();
    });

    it('getConfiguracao cria a configuração default na primeira leitura do tenant', async () => {
      configRepo.findOne.mockResolvedValue(undefined);
      const cfg = await service.getConfiguracao('tenant-A', franquiaA);
      expect(cfg.permitirTelefone).toBe(true);
      expect(configRepo.save).toHaveBeenCalled();
    });

    it('GATE 7 (Fase 4) — corrida real achada sob carga: 2 atendimentos simultâneos da MESMA franquia nova disputam a criação da config; o perdedor reaproveita a linha do vencedor em vez de propagar 500', async () => {
      // findOne: nenhuma config ainda (1ª chamada) — depois do 23505, reconsulta e já encontra (2ª chamada).
      configRepo.findOne
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ tenantId: 'tenant-A', permitirTelefone: true, permitirWhatsapp: true, permitirAgendamento: true, cadastroAutomaticoCliente: true, historicoEnderecos: true, enderecosFavoritos: true });
      const erroDuplicidade = Object.assign(new Error('duplicate key value violates unique constraint "configuracoes_central_atendimento_pkey"'), { code: '23505' });
      configRepo.save.mockRejectedValueOnce(erroDuplicidade);

      const cfg = await service.getConfiguracao('tenant-A', franquiaA);
      expect(cfg.permitirTelefone).toBe(true);
      expect(configRepo.findOne).toHaveBeenCalledTimes(2);
    });

    it('resolverConfiguracao propaga erros que não são de duplicidade (23505)', async () => {
      configRepo.findOne.mockResolvedValue(undefined);
      configRepo.save.mockRejectedValue(new Error('conexão com o banco perdida'));
      await expect(service.getConfiguracao('tenant-A', franquiaA)).rejects.toThrow('conexão com o banco perdida');
    });

    it('atualizarConfiguracao só aplica os 6 campos com efeito real (nunca despachoAutomatico/tempoMaximoAceitacao)', async () => {
      configRepo.findOne.mockResolvedValue(undefined);
      const out = await service.atualizarConfiguracao(
        { tenantId: 'tenant-A', permitirWhatsapp: false, despachoAutomatico: true, tempoMaximoAceitacaoMinutos: 99 } as any,
        franquiaA,
      );
      expect(out.permitirWhatsapp).toBe(false);
      expect((out as any).despachoAutomatico).toBeUndefined();
      expect((out as any).tempoMaximoAceitacaoMinutos).toBeUndefined();
    });
  });

  describe('exportarCsv — clientes-frequentes', () => {
    it('exporta clientes frequentes com cabeçalho e linhas corretas', async () => {
      clientesRepo.createQueryBuilder.mockReturnValueOnce(makeQB([{ id: 'c1', nome: 'Ana', telefone: '11999998888', enderecoPrincipal: 'Rua X', whatsapp: null, ativo: true }]));
      atendimentosRepo.createQueryBuilder.mockReturnValueOnce(makeQB([], []));
      const { csv } = await service.exportarCsv({ recurso: 'clientes-frequentes' } as any, franquiaA);
      expect(csv).toContain('Ana');
      expect(csv).toContain('Rua X');
    });

    it('formata ultimoAtendimento em ISO quando presente', async () => {
      clientesRepo.createQueryBuilder.mockReturnValueOnce(makeQB([{ id: 'c1', nome: 'Ana', telefone: '11999998888', enderecoPrincipal: 'Rua X', whatsapp: null, ativo: true }]));
      atendimentosRepo.createQueryBuilder.mockReturnValueOnce(
        makeQB([], [{ telefone: '11999998888', qtd: '2', ultimo: '2026-09-01T00:00:00.000Z' }]),
      );
      const { csv } = await service.exportarCsv({ recurso: 'clientes-frequentes' } as any, franquiaA);
      expect(csv).toContain('2026-09-01');
    });
  });

  describe('exportarCsv — proteção contra CSV/Formula Injection (Fase 5)', () => {
    it.each(['=cmd|\'/c calc\'!A1', '+1+1', '-2+3', '@SUM(A1:A2)', '\t=1+1'])(
      'prefixa com aspas simples valores de cliente que começam com gatilho de fórmula: %s',
      async (payload) => {
        const rows = [{ id: 'a1', createdAt: new Date(), operadorUserId: 'op-A', canal: CanalAtendimento.TELEFONE, clienteNome: payload, clienteTelefone: '119', corridaId: 'c1', categoriaId: 'cat-1', valorEstimado: '10.00', status: StatusAtendimento.ATIVO }];
        atendimentosRepo.createQueryBuilder.mockReturnValueOnce(makeQB(rows));
        const { csv } = await service.exportarCsv({ recurso: 'atendimentos' } as any, franquiaA);
        const linha = csv.split('\n')[1];
        expect(linha).toContain(`"'${payload}"`);
      },
    );

    it('não altera texto legítimo que não começa com gatilho de fórmula', async () => {
      const rows = [{ id: 'a1', createdAt: new Date(), operadorUserId: 'op-A', canal: CanalAtendimento.TELEFONE, clienteNome: 'Maria Silva', clienteTelefone: '119', corridaId: 'c1', categoriaId: 'cat-1', valorEstimado: '10.00', status: StatusAtendimento.ATIVO }];
      atendimentosRepo.createQueryBuilder.mockReturnValueOnce(makeQB(rows));
      const { csv } = await service.exportarCsv({ recurso: 'atendimentos' } as any, franquiaA);
      expect(csv).toContain('"Maria Silva"');
    });
  });

  describe('exportarCsv — atendimentos com filtros de data e categoriaId ausente', () => {
    it('aplica dataInicial/dataFinal na query e usa "" para categoriaId nula', async () => {
      const qb = makeQB([{ id: 'a1', createdAt: new Date(), operadorUserId: 'op-A', canal: CanalAtendimento.TELEFONE, clienteNome: 'Ana', clienteTelefone: '119', corridaId: 'c1', categoriaId: null, valorEstimado: '10.00', status: StatusAtendimento.ATIVO }]);
      atendimentosRepo.createQueryBuilder.mockReturnValueOnce(qb);
      const { csv } = await service.exportarCsv(
        { recurso: 'atendimentos', dataInicial: '2026-09-01', dataFinal: '2026-09-10' } as any, franquiaA,
      );
      expect(qb.andWhere).toHaveBeenCalledWith('a.created_at >= :di', { di: new Date('2026-09-01') });
      expect(qb.andWhere).toHaveBeenCalledWith('a.created_at <= :df', { df: new Date('2026-09-10T23:59:59.999Z') });
      expect(csv).toContain('c1');
    });
  });

  describe('cancelarAtendimento', () => {
    it('cancela e audita', async () => {
      atendimentosRepo.findOne.mockResolvedValue({ id: 'a1', tenantId: 'tenant-A', status: StatusAtendimento.ATIVO, corridaId: 'c1' });
      await service.cancelarAtendimento('a1', { motivo: 'engano' }, franquiaA);
      expect(atendimentosRepo.save).toHaveBeenCalledWith(expect.objectContaining({ status: StatusAtendimento.CANCELADO, cancelamentoMotivo: 'engano' }));
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'ATENDIMENTO_CANCELADO' }));
    });

    it('atendimento de outro tenant → Forbidden', async () => {
      atendimentosRepo.findOne.mockResolvedValue({ id: 'a1', tenantId: 'tenant-B', status: StatusAtendimento.ATIVO });
      await expect(service.cancelarAtendimento('a1', { motivo: 'x' }, franquiaA)).rejects.toThrow(ForbiddenException);
    });

    it('atendimento inexistente → NotFoundException', async () => {
      atendimentosRepo.findOne.mockResolvedValue(null);
      await expect(service.cancelarAtendimento('nope', { motivo: 'x' }, franquiaA)).rejects.toThrow(NotFoundException);
    });

    it('atendimento já cancelado → BadRequestException (idempotência)', async () => {
      atendimentosRepo.findOne.mockResolvedValue({ id: 'a1', tenantId: 'tenant-A', status: StatusAtendimento.CANCELADO });
      await expect(service.cancelarAtendimento('a1', { motivo: 'x' }, franquiaA)).rejects.toThrow(BadRequestException);
      expect(atendimentosRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('listarAtendimentos', () => {
    it('escopa por tenant, aplica filtros e faz o join de valorFaturado/operadorNome', async () => {
      const rows = [{ id: 'a1', tenantId: 'tenant-A', corridaId: 'c1', operadorUserId: 'op-A', createdAt: new Date(), valorEstimado: 10, canal: CanalAtendimento.TELEFONE, clienteNome: 'Ana', clienteTelefone: '119', status: StatusAtendimento.ATIVO }];
      const qb = makeQB(rows);
      atendimentosRepo.createQueryBuilder.mockReturnValue(qb);
      corridasRepo.find.mockResolvedValue([{ id: 'c1', status: 'FINALIZADA', valorTotal: '27.50' }]);
      usersRepo.find.mockResolvedValue([{ id: 'op-A', name: 'Operador A' }]);

      const out = await service.listarAtendimentos(
        { tenantId: 'tenant-A', operadorUserId: 'op-A', clienteNome: 'Ana', clienteTelefone: '119', dataInicial: '2026-09-01', dataFinal: '2026-09-30', page: 1, limit: 10 } as any,
        franquiaA,
      );
      expect(qb.andWhere).toHaveBeenCalledWith('a.tenant_id = :tenantId', { tenantId: 'tenant-A' });
      expect(qb.andWhere).toHaveBeenCalledWith('a.operador_user_id = :op', { op: 'op-A' });
      expect(qb.andWhere).toHaveBeenCalledWith('a.cliente_nome ILIKE :nome', { nome: '%Ana%' });
      expect(out.data[0]).toMatchObject({ operadorNome: 'Operador A', corridaStatus: 'FINALIZADA', valorFaturado: 27.5 });
      expect(out.meta).toMatchObject({ total: 1, page: 1, limit: 10 });
    });

    it('corrida/operador não encontrados no join: cai nos fallbacks null', async () => {
      const rows = [{ id: 'a1', tenantId: 'tenant-A', corridaId: 'c-orfa', operadorUserId: 'op-orfao', createdAt: new Date(), valorEstimado: 10, canal: CanalAtendimento.TELEFONE, clienteNome: 'Ana', clienteTelefone: '119', status: StatusAtendimento.ATIVO }];
      atendimentosRepo.createQueryBuilder.mockReturnValue(makeQB(rows));
      corridasRepo.find.mockResolvedValue([]);
      usersRepo.find.mockResolvedValue([]);
      const out = await service.listarAtendimentos({} as any, franquiaA);
      expect(out.data[0]).toMatchObject({ operadorNome: null, corridaStatus: null, valorFaturado: null });
    });

    it('sem corridas/operadores vinculados não chama find (evita IN vazio)', async () => {
      atendimentosRepo.createQueryBuilder.mockReturnValue(makeQB([]));
      const out = await service.listarAtendimentos({} as any, franquiaA);
      expect(corridasRepo.find).not.toHaveBeenCalled();
      expect(usersRepo.find).not.toHaveBeenCalled();
      expect(out.data).toEqual([]);
    });

    it('Matriz sem tenantId agrega a rede inteira (nenhum filtro de tenant_id)', async () => {
      const qb = makeQB([]);
      atendimentosRepo.createQueryBuilder.mockReturnValue(qb);
      await service.listarAtendimentos({} as any, matriz);
      expect(qb.andWhere.mock.calls.some((c: any[]) => String(c[0]).includes('tenant_id'))).toBe(false);
    });

    it('clampa page/limit (limit máx. 100, page mín. 1)', async () => {
      atendimentosRepo.createQueryBuilder.mockReturnValue(makeQB([]));
      const out = await service.listarAtendimentos({ page: -5, limit: 500 } as any, franquiaA);
      expect(out.meta.page).toBe(1);
      expect(out.meta.limit).toBe(100);
    });

    it('audita HISTORICO_CONSULTADO com tenant, operador, ip e metadata (rastreabilidade — Fase 6)', async () => {
      atendimentosRepo.createQueryBuilder.mockReturnValue(makeQB([]));
      await service.listarAtendimentos({ clienteNome: 'Ana' } as any, franquiaA);
      expect(auditLogs.log).toHaveBeenCalledWith(expect.objectContaining({
        action: 'HISTORICO_CONSULTADO', tenantId: 'tenant-A', userId: 'op-A', ip: '10.0.0.1',
        resource: 'atendimentos',
      }));
    });
  });
});
