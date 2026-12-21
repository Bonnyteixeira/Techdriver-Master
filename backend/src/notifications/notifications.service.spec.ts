import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { Notification, NotificationChannel } from './entities/notification.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { FcmService } from './fcm.service';
import { EventsGateway } from '../events/events.gateway';
import { contextoRls, executarComContexto } from '../common/rls/rls-context';

function mockQb() {
  const qb: any = {};
  ['where', 'andWhere', 'orderBy', 'skip', 'take'].forEach((m) => { qb[m] = jest.fn().mockReturnValue(qb); });
  qb.getCount = jest.fn().mockResolvedValue(0);
  qb.getMany = jest.fn().mockResolvedValue([]);
  return qb;
}

const mockRepo = {
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  count: jest.fn(),
  createQueryBuilder: jest.fn(),
  manager: { query: jest.fn() },
};
const mockMotoristaRepo = { update: jest.fn(), findOne: jest.fn() };
const mockPassageiroRepo = { update: jest.fn(), findOne: jest.fn() };
const mockFcm = { sendToToken: jest.fn(), sendToMultiple: jest.fn() };
const mockEventsGateway = { notifyUser: jest.fn() };

describe('NotificationsService', () => {
  let service: NotificationsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: getRepositoryToken(Notification), useValue: mockRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristaRepo },
        { provide: getRepositoryToken(Passageiro), useValue: mockPassageiroRepo },
        { provide: FcmService, useValue: mockFcm },
        { provide: EventsGateway, useValue: mockEventsGateway },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('persiste a notificação e emite notification.new na sala pessoal do usuário', async () => {
      const entity = { id: 'n1', userId: 'user-1', tenantId: 't1', title: 'Título', body: 'Corpo', senderName: null };
      mockRepo.create.mockReturnValue(entity);
      mockRepo.save.mockResolvedValue(entity);

      const result = await service.create('user-1', 't1', 'Título', 'Corpo');

      expect(mockRepo.save).toHaveBeenCalled();
      expect(mockEventsGateway.notifyUser).toHaveBeenCalledWith(
        'user-1',
        'notification.new',
        expect.objectContaining({ id: 'n1', senderName: 'Sistema TechDriver' }),
      );
      expect(result).toBe(entity);
    });

    it('persiste o senderName explícito quando informado (disparo de campanha)', async () => {
      const entity = { id: 'n2', userId: 'user-1', tenantId: 't1', senderName: 'TechDriver Catanduva' };
      mockRepo.create.mockReturnValue(entity);
      mockRepo.save.mockResolvedValue(entity);

      await service.create('user-1', 't1', 'Promoção', 'Corpo', NotificationChannel.IN_APP, 'camp-1', 'notification_campaign', 'TechDriver Catanduva');

      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ senderName: 'TechDriver Catanduva' }));
    });

    // AN-56 (Etapa 9) — prova com Postgres real e RLS ligada em
    // test/e2e/etapa9-notificacoes-rls-pg.e2e-spec.ts.
    describe('AN-56 — aviso ao outro lado da corrida no request de posse (RLS)', () => {
      const posseMotorista = { tipo: 'posse' as const, tenantId: 't1', userId: 'user-motorista', papel: 'DRIVER', origem: 'teste' };
      const contextoNoSave = () => {
        let visto: unknown;
        mockRepo.create.mockImplementation((n) => n);
        mockRepo.save.mockImplementation(async (n) => { visto = contextoRls(); return { id: 'n9', ...n }; });
        return () => visto;
      };

      it('request do motorista gravando o aviso do PASSAGEIRO: grava no escopo da franquia, não na posse do motorista', async () => {
        const lido = contextoNoSave();
        await executarComContexto(posseMotorista, () => service.create('user-passageiro', 't1', 'Motorista Encontrado!', 'x', NotificationChannel.PUSH));
        expect(lido()).toEqual(expect.objectContaining({ tipo: 'tenant', tenantId: 't1' }));
      });

      it('aviso para o próprio usuário do JWT continua na posse dele', async () => {
        const lido = contextoNoSave();
        await executarComContexto(posseMotorista, () => service.create('user-motorista', 't1', 'Ganho creditado', 'x'));
        expect(lido()).toBe(posseMotorista);
      });

      it('fora de request de posse (painel, worker) nada muda', async () => {
        const lido = contextoNoSave();
        const painel = { tipo: 'tenant' as const, tenantId: 't1', origem: 'teste' };
        await executarComContexto(painel, () => service.create('user-passageiro', 't1', 'Aprovado', 'x'));
        expect(lido()).toBe(painel);
      });
    });
  });

  describe('avisarCadastroMotoristaParaAnalise', () => {
    it('avisa Matriz e gestores da PRÓPRIA franquia, pula quem não tem o módulo Motoristas, roda como rede', async () => {
      let ctxNaConsulta: unknown;
      mockRepo.manager.query.mockImplementation(async (sql: string, params: unknown[]) => {
        ctxNaConsulta = contextoRls();
        expect(sql).toContain("u.role IN ('MASTER_ADMIN', 'SUPER_ADMIN')");
        expect(sql).toContain("u.role IN ('TENANT_ADMIN', 'MANAGER') AND u.tenant_id = $1");
        expect(params).toEqual(['tenant-A']);
        return [
          { id: 'matriz-1', tenant_id: 'holding', permissoes: null },
          { id: 'gestor-A', tenant_id: 'tenant-A', permissoes: { motoristas: { habilitado: true } } },
          { id: 'sem-modulo', tenant_id: 'tenant-A', permissoes: { motoristas: { habilitado: false } } },
        ];
      });
      mockRepo.create.mockImplementation((v: any) => v);
      mockRepo.save.mockImplementation(async (v: any) => ({ id: 'n', ...v }));

      const n = await service.avisarCadastroMotoristaParaAnalise({ id: 'mot-1', name: 'João', tenantId: 'tenant-A' }, 'AUTOCADASTRO');

      expect(n).toBe(2);
      expect((ctxNaConsulta as { tipo?: string })?.tipo).toBe('rede');
      const salvos = mockRepo.save.mock.calls.map((c: any[]) => c[0]);
      expect(salvos.map((x: any) => x.userId).sort()).toEqual(['gestor-A', 'matriz-1']);
      // tenant da notificação = o do destinatário (o sino filtra pelo tenant do JWT dele)
      expect(salvos.find((x: any) => x.userId === 'matriz-1')).toEqual(expect.objectContaining({ tenantId: 'holding', referenceId: 'mot-1', referenceType: 'MOTORISTA_CADASTRO', title: 'Novo cadastro de motorista' }));
      expect(mockEventsGateway.notifyUser).toHaveBeenCalledWith('gestor-A', 'notification.new', expect.anything());
    });
  });

  describe('sendPush', () => {
    it('inclui o id da notificação criada no payload do FCM (pro app abrir o detalhe certo ao tocar no push)', async () => {
      const entity = { id: 'n3', userId: 'user-1', tenantId: 't1', senderName: null };
      mockRepo.create.mockReturnValue(entity);
      mockRepo.save.mockResolvedValue(entity);

      await service.sendPush('user-1', 't1', 'Corrida Concluída', 'Você ganhou R$ 10,00', 'device-token', { type: 'EARNINGS' });

      expect(mockFcm.sendToToken).toHaveBeenCalledWith('t1', 'device-token', 'Corrida Concluída', 'Você ganhou R$ 10,00', { type: 'EARNINGS', notificationId: 'n3' }, undefined, undefined);
    });

    it('não chama o FCM quando não há token do dispositivo', async () => {
      const entity = { id: 'n4', userId: 'user-1', tenantId: 't1', senderName: null };
      mockRepo.create.mockReturnValue(entity);
      mockRepo.save.mockResolvedValue(entity);

      await service.sendPush('user-1', 't1', 'Título', 'Corpo');

      expect(mockFcm.sendToToken).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('aplica o fallback Sistema TechDriver quando senderName é null', async () => {
      const qb = mockQb();
      qb.getCount.mockResolvedValue(1);
      qb.getMany.mockResolvedValue([{ id: 'n1', senderName: null }]);
      mockRepo.createQueryBuilder.mockReturnValue(qb);
      mockRepo.count.mockResolvedValue(0);

      const result = await service.findAll('user-1', 't1');

      expect(result.data[0].senderName).toBe('Sistema TechDriver');
    });

    it('mantém o senderName real quando já preenchido (campanha)', async () => {
      const qb = mockQb();
      qb.getMany.mockResolvedValue([{ id: 'n1', senderName: 'TechDriver Matriz' }]);
      mockRepo.createQueryBuilder.mockReturnValue(qb);
      mockRepo.count.mockResolvedValue(0);

      const result = await service.findAll('user-1', 't1');

      expect(result.data[0].senderName).toBe('TechDriver Matriz');
    });
  });

  describe('findOne', () => {
    it('retorna a notificação escopada ao usuário com fallback de remetente', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'n1', userId: 'user-1', senderName: null });

      const result = await service.findOne('n1', 'user-1');

      expect(mockRepo.findOne).toHaveBeenCalledWith({ where: { id: 'n1', userId: 'user-1' } });
      expect(result.senderName).toBe('Sistema TechDriver');
    });

    it('lança NotFoundException quando a notificação não existe ou não é do usuário', async () => {
      mockRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne('n1', 'user-1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('registerPushToken', () => {
    it('grava o token no motorista vinculado ao usuário', async () => {
      mockMotoristaRepo.update.mockResolvedValue({ affected: 1 });

      await service.registerPushToken('user-1', 'device-token-abc');

      expect(mockMotoristaRepo.update).toHaveBeenCalledWith({ userId: 'user-1' }, { fcmToken: 'device-token-abc' });
    });

    it('cai para passageiro quando não existe motorista vinculado ao usuário', async () => {
      mockMotoristaRepo.update.mockResolvedValue({ affected: 0 });
      mockPassageiroRepo.update.mockResolvedValue({ affected: 1 });

      await service.registerPushToken('user-1', 'device-token-abc');

      expect(mockPassageiroRepo.update).toHaveBeenCalledWith({ userId: 'user-1' }, { fcmToken: 'device-token-abc' });
    });

    it('lança NotFoundException quando o usuário não corresponde a motorista nem passageiro', async () => {
      mockMotoristaRepo.update.mockResolvedValue({ affected: 0 });
      mockPassageiroRepo.update.mockResolvedValue({ affected: 0 });

      await expect(service.registerPushToken('user-1', 'device-token-abc')).rejects.toThrow(NotFoundException);
    });
  });

  // RN-070 (PUSH-05/06/07): antes só existia o registro in-app.
  describe('notifyWithPush', () => {
    beforeEach(() => {
      const entity = { id: 'n9', userId: 'user-1', tenantId: 't1' };
      mockRepo.create.mockReturnValue(entity);
      mockRepo.save.mockResolvedValue(entity);
    });

    it('grava uma notificação PUSH com referência e entrega no fcmToken do motorista', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'm1', fcmToken: 'tok-mot' });
      await service.notifyWithPush('user-1', 't1', 'Cadastro aprovado!', 'Parabéns', 'm1', 'motorista_status');
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-1', channel: NotificationChannel.PUSH, referenceId: 'm1', referenceType: 'motorista_status' }));
      expect(mockRepo.save).toHaveBeenCalledTimes(1);
      expect(mockFcm.sendToToken).toHaveBeenCalledWith('t1', 'tok-mot', 'Cadastro aprovado!', 'Parabéns',
        { notificationId: 'n9', type: 'motorista_status', referenceId: 'm1' }, undefined, { channelId: 'media_prioridade' });
    });

    it('cai para o fcmToken do passageiro quando o userId não é motorista', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue(null);
      mockPassageiroRepo.findOne.mockResolvedValue({ id: 'p1', fcmToken: 'tok-pas' });
      await service.notifyWithPush('user-1', 't1', 'T', 'B');
      expect(mockFcm.sendToToken).toHaveBeenCalledWith('t1', 'tok-pas', 'T', 'B', { notificationId: 'n9' }, undefined, expect.anything());
    });

    it('sem token: mantém o registro in-app e não chama o FCM', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'm1', fcmToken: null });
      mockPassageiroRepo.findOne.mockResolvedValue(null);
      await service.notifyWithPush('user-1', 't1', 'T', 'B');
      expect(mockRepo.save).toHaveBeenCalledTimes(1);
      expect(mockFcm.sendToToken).not.toHaveBeenCalled();
    });
  });
});
