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

    it('bloqueia canal desabilitado na configuração da franquia', async () => {
      configRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', permitirTelefone: false, permitirWhatsapp: true, permitirAgendamento: true, cadastroAutomaticoCliente: false });
      await expect(service.criarAtendimento({ ...dtoBase } as any, franquiaA)).rejects.toThrow(BadRequestException);
      expect(corridasService.create).not.toHaveBeenCalled();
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
  });
});
