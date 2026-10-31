import { ContextoDeRede } from '../common/rls/rls-context';
import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationTemplate } from './entities/notification-template.entity';
import { NotificationSegment, CriteriosSegmentacao } from './entities/notification-segment.entity';
import { NotificationCampaign, NotificationCampaignStatus, NotificationDestinatarioTipo, NotificationTipoEnvio } from './entities/notification-campaign.entity';
import { Motorista, MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { Passageiro, PassageiroStatus } from '../passageiros/entities/passageiro.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { CreateNotificationTemplateDto } from './dto/notification-template.dto';
import { CreateNotificationSegmentDto } from './dto/notification-segment.dto';
import { CreateNotificationCampaignDto, UpdateNotificationCampaignDto, AudienciaPreviewDto } from './dto/notification-campaign.dto';
import { CriteriosSegmentacaoDto } from './dto/criterios-segmentacao.dto';
import { FcmService } from '../notifications/fcm.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

// Mesmo bypass do resolveScope no controller: ADMIN_ROLES (Matriz) opera globalmente.
function assertTenantAccess(resourceTenantId: string | null | undefined, requester: RequestingUser): void {
  if (ADMIN_ROLES.includes(requester.role)) return;
  if ((resourceTenantId ?? null) !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a recurso de outro tenant');
  }
}

@Injectable()
export class NotificationCampaignsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationCampaignsService.name);

  constructor(
    @InjectRepository(NotificationTemplate) private readonly templateRepo: Repository<NotificationTemplate>,
    @InjectRepository(NotificationSegment) private readonly segmentRepo: Repository<NotificationSegment>,
    @InjectRepository(NotificationCampaign) private readonly campaignRepo: Repository<NotificationCampaign>,
    @InjectRepository(Motorista) private readonly motoristaRepo: Repository<Motorista>,
    @InjectRepository(Passageiro) private readonly passageiroRepo: Repository<Passageiro>,
    @InjectRepository(Tenant) private readonly tenantRepo: Repository<Tenant>,
    private readonly fcmService: FcmService,
    private readonly notificationsService: NotificationsService,
    private readonly auditLogsService: AuditLogsService,
    private readonly configService: ConfigService,
  ) {}

  // AUDITORIA ENTERPRISE GOLD (achado real, reproduzido de propósito) — uma
  // campanha de envio imediato fica em EM_PROCESSAMENTO entre o INSERT
  // inicial e o fim de dispatch() (chamada ao FCM + UPDATE final). Se o
  // processo cair exatamente nessa janela (crash, OOM, `docker restart` —
  // testado ao vivo: subiu uma linha em EM_PROCESSAMENTO manualmente,
  // reiniciei o contêiner, a linha continuou presa pra sempre), não existe
  // NENHUM mecanismo de retomada — diferente de AGENDADA, que tem
  // findAgendadasVencidas()+scheduler. Reconcilia no boot: qualquer campanha
  // ainda em EM_PROCESSAMENTO quando o processo sobe só pode ser resquício
  // de um crash anterior (nenhum request em voo sobrevive a um restart), então
  // é seguro reprocessar — resolverAudiencia() é sempre recalculado na hora
  // (não reusa a lista antiga), então não há duplicação de audiência.
  // RLS Fase C: boot de job de rede — bypass declarado.
  @ContextoDeRede('boot:notification-campaigns.service')
  async onModuleInit(): Promise<void> {
    const travadas = await this.campaignRepo.find({ where: { status: NotificationCampaignStatus.EM_PROCESSAMENTO } });
    if (travadas.length === 0) return;
    this.logger.warn(`${travadas.length} campanha(s) presa(s) em EM_PROCESSAMENTO (resquício de crash anterior) — reprocessando no boot.`);
    for (const campanha of travadas) {
      try {
        await this.dispatchAgendada(campanha);
        this.logger.log(`Campanha travada "${campanha.titulo}" (${campanha.id}) reprocessada com sucesso.`);
      } catch (err) {
        this.logger.error(`Falha ao reprocessar campanha travada ${campanha.id}: ${(err as Error).message}`);
      }
    }
  }

  private audit(tenantId: string | null, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action, resource: 'central-notificacoes', resourceId });
  }

  /* ─── Modelos ─────────────────────────────────────────────────────────── */

  async listTemplates(tenantId?: string): Promise<NotificationTemplate[]> {
    const q = this.templateRepo.createQueryBuilder('t').orderBy('t.created_at', 'DESC');
    if (tenantId) q.where('t.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createTemplate(tenantId: string | null, dto: CreateNotificationTemplateDto, userId?: string): Promise<NotificationTemplate> {
    const novo = await this.templateRepo.save(this.templateRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, userId, 'NOTIF_MODELO_CRIACAO', novo.id);
    return novo;
  }

  async removeTemplate(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.templateRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Modelo não encontrado');
    assertTenantAccess(atual.tenantId, requester);
    await this.templateRepo.delete(id);
    await this.audit(atual.tenantId, requester.sub, 'NOTIF_MODELO_EXCLUSAO', id);
  }

  /* ─── Segmentações ────────────────────────────────────────────────────── */

  async listSegments(tenantId?: string): Promise<NotificationSegment[]> {
    const q = this.segmentRepo.createQueryBuilder('s').orderBy('s.created_at', 'DESC');
    if (tenantId) q.where('s.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createSegment(tenantId: string | null, dto: CreateNotificationSegmentDto, userId?: string): Promise<NotificationSegment> {
    const criterios = this.normalizarCriterios(dto.criterios);
    const novo = await this.segmentRepo.save(this.segmentRepo.create({ nome: dto.nome, descricao: dto.descricao ?? null, criterios, tenantId }));
    await this.audit(tenantId, userId, 'NOTIF_SEGMENTACAO_CRIACAO', novo.id);
    return novo;
  }

  async removeSegment(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.segmentRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Segmentação não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    await this.segmentRepo.delete(id);
    await this.audit(atual.tenantId, requester.sub, 'NOTIF_SEGMENTACAO_EXCLUSAO', id);
  }

  private normalizarCriterios(dto: CriteriosSegmentacaoDto): CriteriosSegmentacao {
    return {
      franquiaIds: dto.franquiaIds ?? [],
      cidades: dto.cidades ?? [],
      publico: (dto.publico as CriteriosSegmentacao['publico']) ?? 'AMBOS',
      status: (dto.status as CriteriosSegmentacao['status']) ?? 'TODOS',
      cadastradoApos: dto.cadastradoApos ?? null,
      faixaUtilizacaoMin: dto.faixaUtilizacaoMin ?? null,
      faixaUtilizacaoMax: dto.faixaUtilizacaoMax ?? null,
    };
  }

  /* ─── Resolução de audiência ──────────────────────────────────────────── */

  // tenantId nulo (Matriz sem franquia selecionada) = rede inteira. Escopo real
  // sempre restrito a: o próprio tenant (franquia) OU, pra Matriz, as franquias
  // escolhidas em criterios.franquiaIds (vazio = toda a rede).
  private tenantsAlvo(tenantId: string | null, criterios?: CriteriosSegmentacao | null): string[] | null {
    if (tenantId) return [tenantId];
    if (criterios?.franquiaIds?.length) return criterios.franquiaIds;
    return null; // null = sem filtro de tenant (rede inteira)
  }

  private aplicarFiltrosComuns<T extends Motorista | Passageiro>(
    qb: ReturnType<Repository<T>['createQueryBuilder']>,
    alias: string,
    tenants: string[] | null,
    criterios?: CriteriosSegmentacao | null,
  ) {
    if (tenants) qb.andWhere(`${alias}.tenant_id IN (:...tenants)`, { tenants });
    if (criterios?.cidades?.length) qb.andWhere(`${alias}.city IN (:...cidades)`, { cidades: criterios.cidades });
    if (criterios?.cadastradoApos) qb.andWhere(`${alias}.created_at >= :cadastradoApos`, { cadastradoApos: criterios.cadastradoApos });
    if (criterios?.faixaUtilizacaoMin !== undefined && criterios?.faixaUtilizacaoMin !== null) qb.andWhere(`${alias}.total_rides >= :min`, { min: criterios.faixaUtilizacaoMin });
    if (criterios?.faixaUtilizacaoMax !== undefined && criterios?.faixaUtilizacaoMax !== null) qb.andWhere(`${alias}.total_rides <= :max`, { max: criterios.faixaUtilizacaoMax });
    return qb;
  }

  // Retorna os registros reais (não só a contagem) — usado tanto pra prévia de
  // audiência (Nova Notificação/Segmentações) quanto pro envio de verdade
  // (precisa dos fcmToken reais dos motoristas/passageiros encontrados).
  async resolverAudiencia(
    tenantId: string | null,
    destinatarioTipo: NotificationDestinatarioTipo,
    criterios?: CriteriosSegmentacao | null,
  ): Promise<{ motoristas: Motorista[]; passageiros: Passageiro[] }> {
    const tenants = this.tenantsAlvo(tenantId, criterios);
    const incluirMotoristas = destinatarioTipo !== NotificationDestinatarioTipo.TODOS_PASSAGEIROS && destinatarioTipo !== NotificationDestinatarioTipo.PASSAGEIROS
      && (destinatarioTipo !== NotificationDestinatarioTipo.SEGMENTACAO_PERSONALIZADA || criterios?.publico !== 'PASSAGEIROS');
    const incluirPassageiros = destinatarioTipo !== NotificationDestinatarioTipo.TODOS_MOTORISTAS && destinatarioTipo !== NotificationDestinatarioTipo.MOTORISTAS
      && (destinatarioTipo !== NotificationDestinatarioTipo.SEGMENTACAO_PERSONALIZADA || criterios?.publico !== 'MOTORISTAS');

    let motoristas: Motorista[] = [];
    if (incluirMotoristas) {
      const qb = this.motoristaRepo.createQueryBuilder('m');
      this.aplicarFiltrosComuns(qb as any, 'm', tenants, criterios);
      if (destinatarioTipo === NotificationDestinatarioTipo.MOTORISTAS) {
        qb.andWhere('m.status = :status', { status: MotoristaSatus.ATIVO });
      } else if (destinatarioTipo === NotificationDestinatarioTipo.SEGMENTACAO_PERSONALIZADA) {
        if (criterios?.status === 'ATIVOS') qb.andWhere('m.status = :status', { status: MotoristaSatus.ATIVO });
        else if (criterios?.status === 'INATIVOS') qb.andWhere('m.status != :status', { status: MotoristaSatus.ATIVO });
      }
      motoristas = await qb.getMany();
    }

    let passageiros: Passageiro[] = [];
    if (incluirPassageiros) {
      const qb = this.passageiroRepo.createQueryBuilder('p');
      this.aplicarFiltrosComuns(qb as any, 'p', tenants, criterios);
      if (destinatarioTipo === NotificationDestinatarioTipo.PASSAGEIROS) {
        qb.andWhere('p.status = :status', { status: PassageiroStatus.ATIVO });
      } else if (destinatarioTipo === NotificationDestinatarioTipo.SEGMENTACAO_PERSONALIZADA) {
        if (criterios?.status === 'ATIVOS') qb.andWhere('p.status = :status', { status: PassageiroStatus.ATIVO });
        else if (criterios?.status === 'INATIVOS') qb.andWhere('p.status != :status', { status: PassageiroStatus.ATIVO });
      }
      passageiros = await qb.getMany();
    }

    return { motoristas, passageiros };
  }

  async previewAudiencia(tenantId: string | null, dto: AudienciaPreviewDto): Promise<{ count: number }> {
    const criterios = dto.criterios ? this.normalizarCriterios(dto.criterios) : null;
    const { motoristas, passageiros } = await this.resolverAudiencia(tenantId, dto.destinatarioTipo, criterios);
    return { count: motoristas.length + passageiros.length };
  }

  /* ─── Campanhas (envio/agendamento/histórico) ────────────────────────── */

  async listCampaigns(tenantId?: string): Promise<NotificationCampaign[]> {
    const q = this.campaignRepo.createQueryBuilder('c').orderBy('c.created_at', 'DESC');
    if (tenantId) q.where('c.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createCampaign(tenantId: string | null, dto: CreateNotificationCampaignDto, userId?: string): Promise<NotificationCampaign> {
    if (dto.tipoEnvio === NotificationTipoEnvio.AGENDADO && (!dto.dataAgendada || !dto.horaAgendada)) {
      throw new BadRequestException('Data e hora são obrigatórias para envio agendado.');
    }
    const criterios = dto.criterios ? this.normalizarCriterios(dto.criterios) : null;
    const { motoristas, passageiros } = await this.resolverAudiencia(tenantId, dto.destinatarioTipo, criterios);

    const campanha = await this.campaignRepo.save(this.campaignRepo.create({
      tenantId,
      titulo: dto.titulo,
      mensagem: dto.mensagem,
      imagem: dto.imagem ?? null,
      imagemNome: dto.imagemNome ?? null,
      urlDestino: dto.urlDestino ?? null,
      tipoEnvio: dto.tipoEnvio,
      dataAgendada: dto.tipoEnvio === NotificationTipoEnvio.AGENDADO ? dto.dataAgendada ?? null : null,
      horaAgendada: dto.tipoEnvio === NotificationTipoEnvio.AGENDADO ? dto.horaAgendada ?? null : null,
      destinatarioTipo: dto.destinatarioTipo,
      segmentacaoNome: dto.segmentacaoNome ?? null,
      criterios,
      status: dto.tipoEnvio === NotificationTipoEnvio.AGORA ? NotificationCampaignStatus.EM_PROCESSAMENTO : NotificationCampaignStatus.AGENDADA,
      destinatariosCount: motoristas.length + passageiros.length,
    }));

    await this.audit(tenantId, userId, 'NOTIF_CAMPANHA_CRIACAO', campanha.id);

    if (dto.tipoEnvio === NotificationTipoEnvio.AGORA) {
      await this.dispatch(campanha, motoristas, passageiros);
    }
    return this.campaignRepo.findOne({ where: { id: campanha.id } }) as Promise<NotificationCampaign>;
  }

  // Chamado tanto na criação (envio imediato) quanto pelo scheduler (agendado que
  // chegou a hora). Recalcula a audiência real na hora do disparo — não reusa a
  // contagem/lista de quando a campanha foi criada, já que motoristas/passageiros
  // podem ter mudado entre o agendamento e o disparo de verdade.
  // "Remetente" na tela de detalhe do app motorista (Central de Notificações
  // não expõe origem nenhuma pro app — só o nome pronto). tenantId nulo é
  // campanha da Matriz (destinatarioTipo TODOS_*/rede inteira); com tenantId
  // é sempre uma franquia disparando pra si mesma (assertTenantAccess já
  // garante isso em toda mutação do controller).
  private async resolveSenderName(tenantId: string | null): Promise<string> {
    if (!tenantId) return 'TechDriver Matriz';
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    if (!tenant) return 'TechDriver Matriz';
    // tenant.name é o nomeFantasia cadastrado no wizard (Cadastro.tsx) — franquias
    // costumam já digitar "TechDriver <cidade>" ali, então prefixar direto duplicava
    // a marca (achado real: "TechDriver TechDriver Catanduva"). Remove um "TechDriver"
    // já presente no início antes de prefixar, pra sempre sair com exatamente um.
    const nome = tenant.name.replace(/^techdriver\s+/i, '').trim();
    return `TechDriver ${nome}`;
  }

  // A imagem chega do painel como data URI (base64, ver ImageUploadArea no
  // frontend) e fica salva assim na coluna `imagem` — nunca em disco/S3. O FCM
  // não aceita base64 em notification.imageUrl, só uma URL HTTPS pública que os
  // servidores do Google conseguem buscar (achado real: o painel mostrava a
  // imagem no preview, mas ela nunca chegava no celular porque dispatch() nem
  // repassava `imagem` pro FCM). GET /notification-campaigns/:id/imagem (rota
  // pública, ver controller) serve o base64 decodificado com o Content-Type
  // certo — essa é a URL que entra no payload do push.
  private imagemUrlPublica(campanhaId: string, temImagem: boolean): string | undefined {
    if (!temImagem) return undefined;
    const base = this.configService.get<string>('API_PUBLIC_URL', 'http://localhost:3001').replace(/\/+$/, '');
    const prefix = this.configService.get<string>('API_PREFIX', 'api/v1').replace(/^\/+|\/+$/g, '');
    return `${base}/${prefix}/notification-campaigns/${campanhaId}/imagem`;
  }

  // Usado pela rota pública GET /notification-campaigns/:id/imagem — decodifica
  // a data URI salva em `imagem` de volta pros bytes reais + mime type, pra
  // servir como imagem HTTP de verdade (é isso que o FCM busca ao entregar o push).
  async getImagemBytes(id: string): Promise<{ buffer: Buffer; mime: string } | null> {
    const campanha = await this.campaignRepo.findOne({ where: { id } });
    if (!campanha?.imagem) return null;
    const match = /^data:([\w/+.-]+);base64,(.+)$/.exec(campanha.imagem);
    if (!match) return null;
    return { mime: match[1], buffer: Buffer.from(match[2], 'base64') };
  }

  private async dispatch(campanha: NotificationCampaign, motoristas: Motorista[], passageiros: Passageiro[]): Promise<void> {
    const tokens = [...motoristas, ...passageiros].map((r) => r.fcmToken).filter((t): t is string => !!t);
    const semToken = motoristas.length + passageiros.length - tokens.length;
    const senderName = await this.resolveSenderName(campanha.tenantId);

    const { successCount, failureCount } = await this.fcmService.sendToMultiple(
      campanha.tenantId,
      tokens,
      campanha.titulo,
      campanha.mensagem,
      { campaignId: campanha.id, ...(campanha.urlDestino ? { url: campanha.urlDestino } : {}) },
      this.imagemUrlPublica(campanha.id, !!campanha.imagem),
    );

    // Registro in-app (Menu do Motorista → Notificações, GET /notifications) —
    // achado real: dispatch() só mandava o push via FCM (efêmero — sem token
    // configurado, ou com o app fechado quando chega, o motorista nunca via a
    // campanha em lugar nenhum). Usa o tenantId REAL do motorista destinatário
    // (não campanha.tenantId, que é null pra campanha global da Matriz) —
    // Notification.tenant_id é NOT NULL e é ele quem o app usa pra escopar a
    // consulta. Vale pros dois perfis: o passageiro também tem conta de usuário
    // (Passageiro.userId, criado no cadastro do app) e a mesma tela de
    // Notificações — antes só o motorista ganhava o registro, e o passageiro
    // recebia o push mas nunca via a mensagem dentro do app.
    const destinatariosApp = [
      ...motoristas.map((r) => ({ perfil: 'motorista', r })),
      ...passageiros.map((r) => ({ perfil: 'passageiro', r })),
    ];
    await Promise.all(
      destinatariosApp
        .filter(({ r }) => r.userId)
        .map(({ perfil, r }) =>
          this.notificationsService
            .create(r.userId as string, r.tenantId, campanha.titulo, campanha.mensagem, undefined, campanha.id, 'notification_campaign', senderName)
            .catch((err) => this.logger.warn(`Registro in-app da campanha ${campanha.id} falhou pro ${perfil} ${r.id}: ${(err as Error).message}`)),
        ),
    );

    await this.campaignRepo.update(campanha.id, {
      status: NotificationCampaignStatus.CONCLUIDA,
      destinatariosCount: motoristas.length + passageiros.length,
      entreguesCount: successCount,
      falhasCount: failureCount + semToken,
      enviadoEm: new Date(),
    });
  }

  async dispatchAgendada(campanha: NotificationCampaign): Promise<void> {
    const { motoristas, passageiros } = await this.resolverAudiencia(campanha.tenantId, campanha.destinatarioTipo, campanha.criterios);
    await this.dispatch(campanha, motoristas, passageiros);
  }

  async updateCampaign(id: string, dto: UpdateNotificationCampaignDto, requester: RequestingUser): Promise<NotificationCampaign> {
    const atual = await this.campaignRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Notificação não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    if (atual.status !== NotificationCampaignStatus.AGENDADA) {
      throw new BadRequestException('Só é possível editar notificações agendadas que ainda não foram enviadas.');
    }
    await this.campaignRepo.update(id, dto);
    await this.audit(atual.tenantId, requester.sub, 'NOTIF_CAMPANHA_EDICAO', id);
    return this.campaignRepo.findOne({ where: { id } }) as Promise<NotificationCampaign>;
  }

  async cancelarCampaign(id: string, requester: RequestingUser): Promise<NotificationCampaign> {
    const atual = await this.campaignRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Notificação não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    // AUDITORIA ENTERPRISE (achado real) — sem esta checagem, era possível
    // "cancelar" uma campanha já CONCLUIDA (entregue de verdade) só trocando
    // o status no banco pra CANCELADA, sem desfazer nem refletir o envio
    // real já ocorrido — quebra a consistência entre o status exibido e o
    // que de fato aconteceu (Histórico passaria a mostrar como cancelada uma
    // campanha que os destinatários já receberam). Só se pode cancelar o que
    // ainda não saiu.
    if (atual.status !== NotificationCampaignStatus.AGENDADA) {
      throw new BadRequestException('Só é possível cancelar notificações agendadas que ainda não foram enviadas.');
    }
    await this.campaignRepo.update(id, { status: NotificationCampaignStatus.CANCELADA });
    await this.audit(atual.tenantId, requester.sub, 'NOTIF_CAMPANHA_CANCELAMENTO', id);
    return this.campaignRepo.findOne({ where: { id } }) as Promise<NotificationCampaign>;
  }

  async reenviarCampaign(id: string, requester: RequestingUser): Promise<NotificationCampaign> {
    const original = await this.campaignRepo.findOne({ where: { id } });
    if (!original) throw new NotFoundException('Notificação não encontrada');
    assertTenantAccess(original.tenantId, requester);
    // AUDITORIA ENTERPRISE (achado real) — sem esta checagem, era possível
    // reenviar uma campanha AGENDADA (que nunca chegou a sair) ou CANCELADA
    // (que o operador explicitamente cancelou) — o frontend só mostra o
    // botão "Reenviar" para CONCLUIDA, mas a API aceitava as três situações
    // igualmente, disparando um envio real de uma campanha que nunca deveria
    // ter saído. Reenvio só faz sentido para o que já foi entregue de verdade.
    if (original.status !== NotificationCampaignStatus.CONCLUIDA) {
      throw new BadRequestException('Só é possível reenviar notificações já concluídas (entregues anteriormente).');
    }

    const { motoristas, passageiros } = await this.resolverAudiencia(original.tenantId, original.destinatarioTipo, original.criterios);
    const copia = await this.campaignRepo.save(this.campaignRepo.create({
      tenantId: original.tenantId,
      titulo: original.titulo,
      mensagem: original.mensagem,
      imagem: original.imagem,
      imagemNome: original.imagemNome,
      urlDestino: original.urlDestino,
      tipoEnvio: NotificationTipoEnvio.AGORA,
      destinatarioTipo: original.destinatarioTipo,
      segmentacaoNome: original.segmentacaoNome,
      criterios: original.criterios,
      status: NotificationCampaignStatus.EM_PROCESSAMENTO,
      destinatariosCount: motoristas.length + passageiros.length,
    }));

    await this.dispatch(copia, motoristas, passageiros);
    await this.audit(original.tenantId, requester.sub, 'NOTIF_CAMPANHA_REENVIO', copia.id);
    return this.campaignRepo.findOne({ where: { id: copia.id } }) as Promise<NotificationCampaign>;
  }

  // Usado só pelo scheduler — campanhas AGENDADA cuja data+hora já passou.
  async findAgendadasVencidas(): Promise<NotificationCampaign[]> {
    return this.campaignRepo.createQueryBuilder('c')
      .where('c.status = :status', { status: NotificationCampaignStatus.AGENDADA })
      .andWhere(`(c.data_agendada + c.hora_agendada::time) <= now()`)
      .getMany();
  }
}
