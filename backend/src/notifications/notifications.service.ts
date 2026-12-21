import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification, NotificationChannel } from './entities/notification.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { FcmService } from './fcm.service';
import { EventsGateway } from '../events/events.gateway';
import { contextoRls, executarComoRede, executarComoTenant } from '../common/rls/rls-context';

const SISTEMA_TECHDRIVER = 'Sistema TechDriver';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly repo: Repository<Notification>,
    @InjectRepository(Motorista)
    private readonly motoristaRepo: Repository<Motorista>,
    @InjectRepository(Passageiro)
    private readonly passageiroRepo: Repository<Passageiro>,
    private readonly fcm: FcmService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  // "Remetente" na tela de detalhe do app motorista — cai em 'Sistema
  // TechDriver' pra tudo que não veio de uma campanha explícita (ride,
  // pagamento, documento, etc — ver referenceType em NotificationsScreen no
  // mobile). Só notification-campaigns.dispatch() grava um senderName real.
  private withSenderFallback(n: Notification): Notification {
    n.senderName = n.senderName ?? SISTEMA_TECHDRIVER;
    return n;
  }

  async create(userId: string, tenantId: string, title: string, body: string, channel = NotificationChannel.IN_APP, referenceId?: string, referenceType?: string, senderName?: string): Promise<Notification> {
    const gravar = () => this.repo.save(this.repo.create({ userId, tenantId, title, body, channel, referenceId, referenceType, senderName }));
    // AN-56 — o aviso ao OUTRO lado da corrida nasce no request de quem agiu
    // (motorista aceita → passageiro; passageiro cancela → motorista). Nesse
    // contexto de posse o INSERT … RETURNING passa pela política de leitura
    // `rls_posse` (user_id = usuário do JWT) e era recusado: com a RLS ligada
    // nenhum desses avisos (nem o push, que vem depois) chegava. É o servidor
    // que escreve em nome do destinatário — grava no escopo da franquia dele,
    // nunca com bypass; a leitura continua presa ao dono.
    const ctx = contextoRls();
    const notification = ctx?.tipo === 'posse' && ctx.userId !== userId
      ? await executarComoTenant(tenantId, 'notificacao-para-outro-usuario', gravar)
      : await gravar();
    // Cenário 1 (app aberto) — atualiza lista/badge em tempo real sem
    // depender de reabrir a tela; a sala pessoal já existe (EventsGateway),
    // só reaproveitada aqui. Nunca bloqueia/falha a criação da notificação.
    this.eventsGateway.notifyUser(userId, 'notification.new', this.withSenderFallback({ ...notification }));
    return notification;
  }

  /**
   * Aviso à equipe que aprova motoristas: cadastro novo chegou pelo app e
   * aguarda análise. Destinatários = quem pode agir na aprovação
   * (MOTORISTA_MGMT_ROLES): Matriz (MASTER/SUPER_ADMIN, enxerga a rede) e
   * TENANT_ADMIN/MANAGER da PRÓPRIA franquia — nunca de outra. Usuário com o
   * módulo Motoristas desligado nas permissões fica de fora. Gravado como
   * notificação in-app (fica no sino do painel até ser lida) e entregue na hora
   * pelo socket (`notification.new`, sala pessoal). O tenant da notificação é o
   * do DESTINATÁRIO: a listagem do sino filtra pelo tenant do JWT dele.
   * Roda como rede (o autocadastro é rota pública, sem usuário logado) e é
   * melhor-esforço: nunca derruba o cadastro.
   */
  async avisarCadastroMotoristaParaAnalise(motorista: { id: string; name: string; tenantId: string }, origem: 'AUTOCADASTRO' | 'COMPLETOU_NO_APP'): Promise<number> {
    return executarComoRede('aviso-cadastro-motorista', async () => {
      const destinatarios = await this.repo.manager.query(
        `SELECT u.id, u.tenant_id, u.permissoes
           FROM users u
          WHERE u.deleted_at IS NULL AND u.status = 'ATIVO'
            AND (u.role IN ('MASTER_ADMIN', 'SUPER_ADMIN')
                 OR (u.role IN ('TENANT_ADMIN', 'MANAGER') AND u.tenant_id = $1))`,
        [motorista.tenantId],
      ) as Array<{ id: string; tenant_id: string | null; permissoes: Record<string, { habilitado?: boolean }> | null }>;
      const comAcesso = destinatarios.filter((u) => u.permissoes?.motoristas?.habilitado !== false);
      const corpo = origem === 'AUTOCADASTRO'
        ? `${motorista.name} se cadastrou pelo aplicativo e aguarda a análise dos documentos.`
        : `${motorista.name} completou pelo aplicativo o cadastro iniciado no painel e aguarda a análise.`;
      await Promise.all(comAcesso.map((u) =>
        this.create(u.id, u.tenant_id ?? motorista.tenantId, 'Novo cadastro de motorista', corpo, NotificationChannel.IN_APP, motorista.id, 'MOTORISTA_CADASTRO')
          .catch(() => null)));
      return comAcesso.length;
    });
  }

  async sendPush(
    userId: string,
    tenantId: string,
    title: string,
    body: string,
    fcmToken?: string,
    data?: Record<string, string>,
    overrides?: { channelId?: string; sound?: string },
  ): Promise<void> {
    const notification = await this.create(userId, tenantId, title, body, NotificationChannel.PUSH);
    if (fcmToken) {
      // notificationId no payload — é o que deixa o app abrir a tela de
      // detalhe certa ao tocar no push com o app fechado/em background (ver
      // usePushNotifications.ts no mobile), sem precisar adivinhar qual das
      // notificações do usuário acabou de chegar.
      await this.fcm.sendToToken(tenantId, fcmToken, title, body, { ...data, notificationId: notification.id }, undefined, overrides);
    }
  }

  // RN-070 (PUSH-05/06/07): transições da conta do motorista (cadastro,
  // documento, saque) só viravam notificação in-app — com o app fechado o
  // motorista nunca sabia que foi aprovado ou que o saque caiu. Grava UMA
  // notificação (com a referência, para o app abrir a tela certa) e entrega
  // o push no fcmToken do motorista/passageiro dono do userId. Sem token, o
  // registro in-app continua valendo; falha do FCM nunca derruba o fluxo.
  async notifyWithPush(
    userId: string,
    tenantId: string,
    title: string,
    body: string,
    referenceId?: string,
    referenceType?: string,
  ): Promise<Notification> {
    const notification = await this.create(userId, tenantId, title, body, NotificationChannel.PUSH, referenceId, referenceType);
    const fcmToken = await this.resolveFcmToken(userId);
    if (fcmToken) {
      const data: Record<string, string> = { notificationId: notification.id };
      if (referenceType) data.type = referenceType;
      if (referenceId) data.referenceId = referenceId;
      await this.fcm.sendToToken(tenantId, fcmToken, title, body, data, undefined, this.MEDIA_PRIORIDADE);
    }
    return notification;
  }

  private async resolveFcmToken(userId: string): Promise<string | null> {
    const motorista = await this.motoristaRepo.findOne({ where: { userId }, select: { id: true, fcmToken: true } });
    if (motorista?.fcmToken) return motorista.fcmToken;
    const passageiro = await this.passageiroRepo.findOne({ where: { userId }, select: { id: true, fcmToken: true } });
    return passageiro?.fcmToken ?? null;
  }

  // Prioridade média (RN de priorização do prompt de reconstrução da Central
  // de Som): atualizações de uma corrida já em andamento/paga, não a oferta
  // em si — essa (notifyNewRideOffer, abaixo) é a única de prioridade alta,
  // com canal por som escolhido pelo motorista.
  private readonly MEDIA_PRIORIDADE = { channelId: 'media_prioridade' };

  async notifyRideAccepted(passengerFcmToken: string, passengerId: string, tenantId: string, rideId: string, driverName: string): Promise<void> {
    await this.sendPush(passengerId, tenantId, 'Motorista Encontrado!', `${driverName} aceitou sua corrida`, passengerFcmToken, { rideId, type: 'RIDE_ACCEPTED' }, this.MEDIA_PRIORIDADE);
  }

  // PUSH-01 — motorista saiu para o embarque (MOTORISTA_A_CAMINHO).
  async notifyDriverEnRoute(passengerFcmToken: string | undefined, passengerUserId: string, tenantId: string, rideId: string, driverName: string): Promise<void> {
    await this.sendPush(passengerUserId, tenantId, 'Motorista a Caminho', `${driverName} está a caminho do local de embarque`, passengerFcmToken, { rideId, type: 'DRIVER_EN_ROUTE' }, this.MEDIA_PRIORIDADE);
  }

  async notifyDriverArrived(passengerFcmToken: string, passengerId: string, tenantId: string, rideId: string): Promise<void> {
    await this.sendPush(passengerId, tenantId, 'Motorista Chegou!', 'Seu motorista está aguardando', passengerFcmToken, { rideId, type: 'DRIVER_ARRIVED' }, this.MEDIA_PRIORIDADE);
  }

  async notifyRideStarted(passengerFcmToken: string, passengerId: string, tenantId: string, rideId: string): Promise<void> {
    await this.sendPush(passengerId, tenantId, 'Corrida Iniciada', 'Boa viagem!', passengerFcmToken, { rideId, type: 'RIDE_STARTED' }, this.MEDIA_PRIORIDADE);
  }

  async notifyRideFinished(passengerFcmToken: string, passengerId: string, tenantId: string, rideId: string, value: string): Promise<void> {
    await this.sendPush(passengerId, tenantId, 'Corrida Finalizada', `Total: R$ ${value}`, passengerFcmToken, { rideId, type: 'RIDE_FINISHED' }, this.MEDIA_PRIORIDADE);
  }

  // RN-056 — o motorista desistiu antes do embarque e a corrida voltou à busca.
  async notifyRideRedispatched(passengerFcmToken: string | undefined, passengerUserId: string, tenantId: string, rideId: string): Promise<void> {
    await this.sendPush(passengerUserId, tenantId, 'Procurando Outro Motorista', 'O motorista não pôde seguir com a corrida. Já estamos buscando outro para você.', passengerFcmToken, { rideId, type: 'RIDE_REDISPATCHED' }, this.MEDIA_PRIORIDADE);
  }

  // `motivo` (CancelamentoMotivo) vai no payload pro app distinguir a causa
  // (EST-03) sem depender do texto do corpo.
  async notifyRideCancelled(fcmToken: string, userId: string, tenantId: string, rideId: string, cancelledBy: string, motivo?: string): Promise<void> {
    await this.sendPush(
      userId, tenantId, 'Corrida Cancelada', `Cancelada por: ${cancelledBy}`, fcmToken,
      { rideId, type: 'RIDE_CANCELLED', ...(motivo ? { motivo } : {}) }, this.MEDIA_PRIORIDADE,
    );
  }

  // P0-22 / PUSH-03 — fim da janela de despacho sem aceite. Tipo próprio
  // (NO_DRIVER_FOUND) porque o toque abre PASSENGER_NO_DRIVER_FOUND (tentar
  // de novo), não o detalhe genérico da notificação.
  async notifyNoDriverFound(passengerFcmToken: string, passengerUserId: string, tenantId: string, rideId: string): Promise<void> {
    await this.sendPush(
      passengerUserId, tenantId, 'Nenhum motorista disponível',
      'Não encontramos motorista para a sua corrida e o pagamento foi revertido. Toque para tentar de novo.',
      passengerFcmToken, { rideId, type: 'NO_DRIVER_FOUND', motivo: 'MOTORISTA_NAO_ENCONTRADO' }, this.MEDIA_PRIORIDADE,
    );
  }

  async notifyPaymentApproved(passengerFcmToken: string, passengerId: string, tenantId: string, value: string): Promise<void> {
    await this.sendPush(passengerId, tenantId, 'Pagamento Aprovado', `R$ ${value} processado com sucesso`, passengerFcmToken, { type: 'PAYMENT_APPROVED' }, this.MEDIA_PRIORIDADE);
  }

  async notifyEarnings(driverFcmToken: string, driverId: string, tenantId: string, value: string): Promise<void> {
    await this.sendPush(driverId, tenantId, 'Corrida Concluída', `Você ganhou R$ ${value}`, driverFcmToken, { type: 'EARNINGS' }, this.MEDIA_PRIORIDADE);
  }

  // BR-SOUND-003/008 — a única notificação de prioridade alta: nova oferta de
  // corrida disponível pro motorista. `soundId` é o `newRideSoundId` gravado
  // em User (motorista.userId) — o canal `ride_<soundId>` já foi criado no
  // app na inicialização (ensureAndroidChannels, usePushNotifications.ts),
  // um por som possível, porque o Android trava o som de um canal depois de
  // criado. Chamado por CorridasService.create() pra cada motorista convocado.
  async notifyNewRideOffer(driverFcmToken: string, driverUserId: string, tenantId: string, rideId: string, soundId: string): Promise<void> {
    await this.sendPush(
      driverUserId, tenantId, 'Nova Corrida Disponível', 'Toque para ver os detalhes da corrida.',
      driverFcmToken, { rideId, type: 'RIDE_OFFER' }, { channelId: `ride_${soundId}`, sound: soundId },
    );
  }

  // tenantId ausente = usuário global (MASTER_ADMIN/SUPER_ADMIN, sem tenant próprio) —
  // nesse caso o filtro por user_id já é suficiente; forçar um tenant_id inexistente
  // quebraria a query (a coluna é UUID, não aceita um valor sentinela como string).
  async findAll(userId: string, tenantId?: string | null, page = 1, limit = 30) {
    const q = this.repo.createQueryBuilder('n')
      .where('n.user_id = :userId', { userId })
      .orderBy('n.created_at', 'DESC');
    if (tenantId) q.andWhere('n.tenant_id = :tenantId', { tenantId });

    const total = await q.getCount();
    const unread = await this.repo.count({ where: { userId, ...(tenantId ? { tenantId } : {}), isRead: false } });
    const data = await q.skip((page - 1) * limit).take(limit).getMany();
    return { data: data.map((n) => this.withSenderFallback(n)), meta: { total, unread, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // Abertura da tela de detalhe a partir de um toque em push com o app frio
  // (sem params de navegação disponíveis — só o id vindo do payload da FCM).
  async findOne(id: string, userId: string): Promise<Notification> {
    const notification = await this.repo.findOne({ where: { id, userId } });
    if (!notification) throw new NotFoundException('Notificação não encontrada');
    return this.withSenderFallback(notification);
  }

  // POST /notifications/push-token — grava o token nativo do dispositivo pra
  // sendToToken/sendToMultiple (fcm.service.ts) conseguirem entregar push de
  // verdade. Reaproveita a coluna fcmToken que Motorista/Passageiro já têm
  // (mesma usada pelo dispatch de campanhas) — nenhuma tabela de device nova.
  // Tenta motorista primeiro (ator mais comum desta rota historicamente) e
  // cai pra passageiro — achado real: até aqui só gravava em Motorista, então
  // nenhum passageiro jamais recebia push nativo (a tela reaproveitada do
  // motorista chama esta mesma rota pros dois perfis).
  async registerPushToken(userId: string, fcmToken: string): Promise<void> {
    const motoristaResult = await this.motoristaRepo.update({ userId }, { fcmToken });
    if (motoristaResult.affected) return;
    const passageiroResult = await this.passageiroRepo.update({ userId }, { fcmToken });
    if (!passageiroResult.affected) throw new NotFoundException('Usuário não corresponde a um motorista ou passageiro');
  }

  async markAsRead(id: string, userId: string): Promise<Notification> {
    const notification = await this.repo.findOne({ where: { id, userId } });
    if (!notification) throw new NotFoundException('Notificação não encontrada');
    await this.repo.update(id, { isRead: true, readAt: new Date() });
    return this.repo.findOne({ where: { id } });
  }

  // Menu do Motorista — Notificações: segurar uma mensagem e excluí-la (igual
  // apps modernos de e-mail). Mesmo padrão de escopo de markAsRead — só apaga
  // se a notificação for realmente do userId que está pedindo.
  async deleteOne(id: string, userId: string): Promise<void> {
    const notification = await this.repo.findOne({ where: { id, userId } });
    if (!notification) throw new NotFoundException('Notificação não encontrada');
    await this.repo.delete(id);
  }

  async markAllAsRead(userId: string, tenantId?: string | null): Promise<void> {
    await this.repo.update({ userId, ...(tenantId ? { tenantId } : {}), isRead: false }, { isRead: true, readAt: new Date() });
  }

  // Menu do Motorista — Notificações: "Excluir mensagens lidas". Só apaga o
  // que já está isRead=true — nunca uma não lida, mesmo que o cliente tente
  // (não há como pedir "apagar tudo" por aqui, só o subconjunto lido).
  async deleteRead(userId: string, tenantId?: string | null): Promise<number> {
    const result = await this.repo.delete({ userId, ...(tenantId ? { tenantId } : {}), isRead: true });
    return result.affected ?? 0;
  }
}
