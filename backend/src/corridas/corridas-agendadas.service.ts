import { Injectable, Logger, BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { CorridaAgendada, StatusAgendamento } from './entities/corrida-agendada.entity';
import { CreateCorridaAgendadaDto } from './dto/create-corrida-agendada.dto';
import { UpdateCorridaAgendadaDto } from './dto/update-corrida-agendada.dto';
import { CorridasService } from './corridas.service';
import { PagamentoMetodo } from './entities/corrida.entity';
import { PassageirosService } from '../passageiros/passageiros.service';
import { MotoristasService } from '../motoristas/motoristas.service';
import { MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { TenantsService } from '../tenants/tenants.service';
import { TenantStatus } from '../tenants/entities/tenant.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { servicoBloqueiaAgendamento } from '../custom-services/custom-service-operational-rules';

export interface CorridaAgendadaView extends CorridaAgendada {
  passageiroNome: string;
  motoristaNome: string | null;
}

// C-01 (hardening): papéis Matriz (ADMIN_ROLES) operam em qualquer tenant via
// ?tenantId=; papéis de franquia ficam travados no próprio tenant do JWT.
// Mesmo padrão de custom-services / dispatch / notification-campaigns.
export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

function assertTenantAccess(resourceTenantId: string | null | undefined, requester: RequestingUser): void {
  if (ADMIN_ROLES.includes(requester.role)) return;
  if ((resourceTenantId ?? null) !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a agendamento de outro tenant');
  }
}

// Campos do agendamento que uma edição pode tocar — nunca tenantId nem
// passageiroId (identidade/escopo resolvidos na criação).
const CAMPOS_MUTAVEIS = new Set(['data', 'hora', 'origem', 'destino', 'categoria', 'status']);
// 2ª passada (verificação): `status` na edição é limitado aos estados que o
// operador controla. EM_EXECUCAO e FINALIZADA são geridos exclusivamente pelo
// scheduler — deixar um operador escrevê-los permitia burlar o disparo
// (EM_EXECUCAO faz o scheduler pular) ou marcar disparo falso (FINALIZADA).
const STATUS_EDITAVEIS = new Set<string>([
  StatusAgendamento.AGENDADA, StatusAgendamento.CONFIRMADA, StatusAgendamento.CANCELADA,
]);

@Injectable()
export class CorridasAgendadasService {
  private readonly logger = new Logger(CorridasAgendadasService.name);

  constructor(
    @InjectRepository(CorridaAgendada)
    private readonly repo: Repository<CorridaAgendada>,
    @InjectRepository(CustomService)
    private readonly customServicesRepo: Repository<CustomService>,
    private readonly corridasService: CorridasService,
    private readonly passageirosService: PassageirosService,
    private readonly motoristasService: MotoristasService,
    private readonly tenantsService: TenantsService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private async withNomes(agendadas: CorridaAgendada[]): Promise<CorridaAgendadaView[]> {
    const passageiroIds = [...new Set(agendadas.map((a) => a.passageiroId))];
    const motoristaIds = [...new Set(agendadas.map((a) => a.motoristaId).filter((v): v is string => !!v))];
    const [passageiros, motoristas] = await Promise.all([
      Promise.all(passageiroIds.map((id) => this.passageirosService.findOne(id).catch(() => null))),
      Promise.all(motoristaIds.map((id) => this.motoristasService.findOne(id).catch(() => null))),
    ]);
    const nomePassageiro = new Map(passageiros.filter(Boolean).map((p) => [p!.id, p!.name]));
    const nomeMotorista = new Map(motoristas.filter(Boolean).map((m) => [m!.id, m!.name]));
    return agendadas.map((a) => ({
      ...a,
      passageiroNome: nomePassageiro.get(a.passageiroId) ?? '—',
      motoristaNome: a.motoristaId ? (nomeMotorista.get(a.motoristaId) ?? '—') : null,
    }));
  }

  async list(tenantId?: string): Promise<CorridaAgendadaView[]> {
    const where = tenantId ? { tenantId } : {};
    // 2ª passada (verificação): teto defensivo mesmo numa listagem administrativa
    // de baixo volume — nenhuma listagem do módulo devolve a tabela inteira.
    const agendadas = await this.repo.find({ where, order: { data: 'DESC', hora: 'DESC' }, take: 500 });
    return this.withNomes(agendadas);
  }

  async findOne(id: string): Promise<CorridaAgendada> {
    const agendada = await this.repo.findOne({ where: { id } });
    if (!agendada) throw new NotFoundException('Agendamento não encontrado');
    return agendada;
  }

  // Resolve o tenant alvo e valida a integridade do agendamento: tenant ATIVO,
  // passageiro do tenant, motorista (se informado) do tenant e ATIVO.
  private async resolverEValidar(
    tenantIdInformado: string,
    passageiroId: string,
    motoristaId: string | null | undefined,
    requester: RequestingUser,
  ): Promise<{ tenantId: string; motoristaId: string | null }> {
    const tenantId = ADMIN_ROLES.includes(requester.role)
      ? tenantIdInformado
      : (requester.tenantId ?? undefined);
    if (!tenantId) throw new BadRequestException('Tenant do agendamento não pôde ser resolvido');

    const tenant = await this.tenantsService.findOne(tenantId).catch(() => null);
    if (!tenant || tenant.status !== TenantStatus.ATIVO) {
      throw new BadRequestException('Operação (tenant) inválida ou não está ativa para agendamento');
    }

    const passageiro = await this.passageirosService.findOne(passageiroId).catch(() => null);
    if (!passageiro || passageiro.tenantId !== tenantId) {
      throw new BadRequestException('Passageiro informado não pertence a esta operação');
    }

    let motoristaFinal: string | null = null;
    if (motoristaId) {
      const motorista = await this.motoristasService.findOne(motoristaId).catch(() => null);
      if (!motorista || motorista.tenantId !== tenantId) {
        throw new BadRequestException('Motorista informado não pertence a esta operação');
      }
      if (motorista.status !== MotoristaSatus.ATIVO) {
        throw new BadRequestException('Motorista informado não está ativo');
      }
      motoristaFinal = motorista.id;
    }

    return { tenantId, motoristaId: motoristaFinal };
  }

  async create(dto: CreateCorridaAgendadaDto, requester: RequestingUser, ip?: string): Promise<CorridaAgendada> {
    // C-01 (hardening): nunca confiar em tenantId/passageiroId/motoristaId do
    // corpo sem validar. Antes, um TENANT_ADMIN de uma franquia agendava uma
    // corrida com tenantId de outra e o scheduler a materializava lá.
    const { tenantId, motoristaId } = await this.resolverEValidar(
      dto.tenantId, dto.passageiroId, dto.motoristaId, requester,
    );

    // Missão Enterprise Gold (achado C2 — Regras Operacionais,
    // `permitirAgendamento`) — o toggle vira um bloqueio real aqui: um
    // serviço com `permitirAgendamento=false` nunca chega a ser anexado a um
    // agendamento, não só "avisa" na tela. Mesmo cuidado de tenant do
    // achado A — um serviceOptionId de outro tenant nunca é resolvido.
    const servicoIds = (dto.serviceOptionIds ?? []).filter((s): s is string => !!s);
    const servicos = servicoIds.length
      ? await this.customServicesRepo.find({ where: { id: In(servicoIds), tenantId } })
      : [];
    const bloqueado = servicos.find((s) => servicoBloqueiaAgendamento(s));
    if (bloqueado) {
      throw new BadRequestException(`O serviço "${bloqueado.nome}" não permite agendamento.`);
    }

    const agendada = await this.repo.save(this.repo.create({
      tenantId,
      passageiroId: dto.passageiroId,
      motoristaId,
      data: dto.data,
      hora: dto.hora,
      origem: dto.origem,
      destino: dto.destino,
      categoria: dto.categoria ?? null,
      serviceOptionIds: servicos.map((s) => s.id),
      observacao: dto.observacao ?? null,
      anexos: dto.anexos ?? null,
    }));

    void this.auditLogsService.log({
      tenantId, userId: requester.sub, action: 'SCHEDULED_RIDE_CREATED',
      resource: 'corridas_agendadas', resourceId: agendada.id, ip,
      metadata: { actorRole: requester.role, passageiroId: dto.passageiroId, motoristaId, data: dto.data, hora: dto.hora },
    });

    return agendada;
  }

  async update(id: string, dto: UpdateCorridaAgendadaDto, requester: RequestingUser, ip?: string): Promise<CorridaAgendada> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);

    // Whitelist — tenantId/passageiroId nunca entram por aqui.
    const patch: Record<string, unknown> = {};
    for (const [chave, valor] of Object.entries(dto)) {
      if (valor === undefined || !CAMPOS_MUTAVEIS.has(chave)) continue;
      if (chave === 'status' && !STATUS_EDITAVEIS.has(valor as string)) {
        throw new BadRequestException('Status de agendamento não editável por esta rota (EM_EXECUCAO/FINALIZADA são geridos pelo sistema)');
      }
      patch[chave] = valor;
    }
    // motoristaId pode ser reatribuído, mas validado contra o tenant do registro.
    if (dto.motoristaId !== undefined) {
      if (dto.motoristaId === null) {
        patch.motoristaId = null;
      } else {
        const motorista = await this.motoristasService.findOne(dto.motoristaId).catch(() => null);
        if (!motorista || motorista.tenantId !== atual.tenantId) {
          throw new BadRequestException('Motorista informado não pertence a esta operação');
        }
        if (motorista.status !== MotoristaSatus.ATIVO) {
          throw new BadRequestException('Motorista informado não está ativo');
        }
        patch.motoristaId = motorista.id;
      }
    }

    if (Object.keys(patch).length > 0) {
      await this.repo.update(id, patch);
      void this.auditLogsService.log({
        tenantId: atual.tenantId, userId: requester.sub, action: 'SCHEDULED_RIDE_UPDATED',
        resource: 'corridas_agendadas', resourceId: id, ip,
        metadata: { actorRole: requester.role, campos: Object.keys(patch) },
      });
    }
    return this.findOne(id);
  }

  async cancel(id: string, requester: RequestingUser, ip?: string): Promise<CorridaAgendada> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    // 3ª passada (red-team): claim atômico — só cancela enquanto o agendamento
    // ainda não entrou em disparo. Sem isso, um cancelamento concorrente com o
    // scheduler deixava o registro CANCELADA mas com uma corrida real já
    // materializada (corridaId preenchido logo depois).
    const claim = await this.repo.update(
      { id, status: In([StatusAgendamento.AGENDADA, StatusAgendamento.CONFIRMADA]) },
      { status: StatusAgendamento.CANCELADA },
    );
    if (!claim.affected) {
      throw new ConflictException('Agendamento não pode ser cancelado — já está em execução ou finalizado');
    }
    void this.auditLogsService.log({
      tenantId: atual.tenantId, userId: requester.sub, action: 'SCHEDULED_RIDE_CANCELLED',
      resource: 'corridas_agendadas', resourceId: id, ip,
      metadata: { actorRole: requester.role },
    });
    return this.findOne(id);
  }

  // Usado pelo scheduler — agendamentos ainda não disparados cujo horário já
  // chegou. `data`+`hora` são colunas separadas (mesmo shape da tela antiga),
  // comparadas como timestamp combinado em SQL bruto pra não precisar de
  // parsing de timezone no lado da aplicação.
  async findVencidos(): Promise<CorridaAgendada[]> {
    const agora = new Date();
    return this.repo
      .createQueryBuilder('a')
      .where('a.status IN (:...status)', { status: [StatusAgendamento.AGENDADA, StatusAgendamento.CONFIRMADA] })
      .andWhere("(a.data::text || ' ' || a.hora)::timestamp <= :agora", { agora })
      .andWhere('a.corrida_id IS NULL')
      .getMany();
  }

  // Dispara a Corrida real (SOLICITADA) e vincula o agendamento a ela.
  // C-01 (hardening): trava atômica de status (só um worker/execução processa
  // cada agendamento, mesmo que o job BullMQ rode 2x) + revalidação de
  // integridade antes de materializar a corrida no tenant.
  async dispatch(agendada: CorridaAgendada): Promise<void> {
    const claim = await this.repo.update(
      { id: agendada.id, status: In([StatusAgendamento.AGENDADA, StatusAgendamento.CONFIRMADA]), corridaId: IsNull() },
      { status: StatusAgendamento.EM_EXECUCAO },
    );
    if (!claim.affected) return; // outro worker já pegou / já disparado

    try {
      // Revalida a integridade — o agendamento pode ter ficado tempo parado e
      // o tenant/passageiro mudado de estado nesse meio-tempo. Inconsistência
      // estrutural (passageiro de outro tenant) é PERMANENTE → cancela o
      // agendamento pra não ficar em loop de erro no scheduler; tenant apenas
      // suspenso é TRANSIENTE → devolve pra fila e tenta de novo depois.
      const passageiro = await this.passageirosService.findOne(agendada.passageiroId).catch(() => null);
      if (!passageiro || passageiro.tenantId !== agendada.tenantId) {
        await this.repo.update(agendada.id, { status: StatusAgendamento.CANCELADA });
        this.logger.warn(`Agendamento ${agendada.id} cancelado: passageiro ${agendada.passageiroId} não pertence ao tenant ${agendada.tenantId}`);
        return;
      }
      const tenant = await this.tenantsService.findOne(agendada.tenantId).catch(() => null);
      if (!tenant || tenant.status !== TenantStatus.ATIVO) {
        throw new BadRequestException(`Tenant ${agendada.tenantId} não está ativo`);
      }

      const corrida = await this.corridasService.create({
        tenantId: agendada.tenantId,
        passageiroId: agendada.passageiroId,
        origemEndereco: agendada.origem,
        destinoEndereco: agendada.destino,
        pagamentoMetodo: PagamentoMetodo.DINHEIRO,
        serviceOptionIds: agendada.serviceOptionIds ?? undefined,
        observacaoPassageiro: agendada.observacao ?? undefined,
        anexos: agendada.anexos ?? undefined,
      });
      await this.repo.update(agendada.id, { corridaId: corrida.id });
    } catch (err) {
      // Erro transiente — devolve o agendamento pra fila (sem corrida vinculada)
      // e propaga; o scheduler loga o erro por agendamento.
      await this.repo.update(agendada.id, { status: StatusAgendamento.AGENDADA });
      throw err;
    }
  }
}
