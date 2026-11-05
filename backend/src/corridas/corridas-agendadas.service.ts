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
import { CotacaoService } from './cotacao/cotacao.service';
import { AgendarCorridaPassageiroDto } from './dto/agendar-corrida-passageiro.dto';
import { dataHoraBrasilia } from './agendamento-regras';

/** RN-078 — visão do agendamento para o próprio passageiro (sem dados internos). */
export interface AgendamentoPassageiroView {
  id: string;
  status: StatusAgendamento;
  agendadoPara: Date | null;
  data: string;
  hora: string;
  origem: string;
  destino: string;
  paradas: { endereco?: string; lat: number; lng: number }[];
  categoriaId: string | null;
  categoria: string | null;
  pagamentoMetodo: string | null;
  valorCotado: number | null;
  corridaId: string | null;
  podeCancelar: boolean;
}

const STATUS_CANCELAVEIS = [StatusAgendamento.AGENDADA, StatusAgendamento.CONFIRMADA];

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
    private readonly cotacoes: CotacaoService,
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

  // ─── RN-078 — agendamento pelo passageiro (app) ──────────────────────────
  // Passageiro e tenant SEMPRE do JWT. Exige cotação emitida para o mesmo
  // horário (preço travado, inclusive a dinâmica daquele horário), categoria
  // com allowsScheduling e antecedência dentro da janela da franquia. A
  // cotação é consumida na mesma transação que grava o agendamento; a corrida
  // disparada pelo scheduler herda o valor travado.

  private async passageiroDoJwt(requester: RequestingUser) {
    const passageiro = await this.cotacoes.passageiroDoUsuario(requester.sub);
    if (!passageiro) throw new ForbiddenException('Usuário autenticado não corresponde a um passageiro');
    return passageiro;
  }

  async criarPeloPassageiro(dto: AgendarCorridaPassageiroDto, requester: RequestingUser, ip?: string): Promise<AgendamentoPassageiroView> {
    const passageiro = await this.passageiroDoJwt(requester);
    const tenantId = passageiro.tenantId;
    const agendadoPara = new Date(dto.agendadoPara);

    const tenant = await this.tenantsService.findOne(tenantId).catch(() => null);
    if (!tenant || tenant.status !== TenantStatus.ATIVO) {
      throw new BadRequestException('Operação (tenant) inválida ou não está ativa para agendamento');
    }

    // Categoria agendável + antecedência (mesmas regras da estimativa).
    const categoria = await this.corridasService.assertAgendavel(tenantId, dto.categoriaId ?? null, agendadoPara);

    const servicoIds = (dto.serviceOptionIds ?? []).filter((s): s is string => !!s);
    const servicos = servicoIds.length
      ? await this.customServicesRepo.find({ where: { id: In(servicoIds), tenantId } })
      : [];
    const bloqueado = servicos.find((s) => servicoBloqueiaAgendamento(s));
    if (bloqueado) {
      throw new BadRequestException(`O serviço "${bloqueado.nome}" não permite agendamento.`);
    }

    // Cotação: dona, validade, mesmos pontos/categoria/serviços/cupom E o mesmo horário.
    const cotacao = await this.cotacoes.validar(dto.quoteId, {
      tenantId, passageiroId: passageiro.id,
      entrada: { ...dto, serviceOptionIds: servicos.map((s) => s.id), agendadoPara },
    });

    const { data, hora } = dataHoraBrasilia(agendadoPara);
    const salvo = await this.repo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(CorridaAgendada);
      const agendada = await repo.save(repo.create({
        tenantId,
        passageiroId: passageiro.id,
        motoristaId: null,
        data, hora, agendadoPara,
        origem: dto.origemEndereco,
        destino: dto.destinoEndereco,
        origemLat: dto.origemLat, origemLng: dto.origemLng,
        destinoLat: dto.destinoLat, destinoLng: dto.destinoLng,
        paradas: dto.paradas?.length ? dto.paradas.map((p) => ({ endereco: p.endereco, lat: p.lat, lng: p.lng })) : null,
        categoriaId: cotacao.categoriaId,
        categoria: categoria.name,
        pagamentoMetodo: dto.pagamentoMetodo ?? PagamentoMetodo.DINHEIRO,
        cupomCodigo: dto.cupomCodigo?.trim() ? dto.cupomCodigo.trim().toUpperCase() : null,
        serviceOptionIds: servicos.map((s) => s.id),
        observacao: dto.observacaoPassageiro ?? null,
        cotacaoId: cotacao.id,
        valorCotado: Number(cotacao.total),
      }));
      await this.cotacoes.consumirParaAgendamento(manager, cotacao.id);
      return agendada;
    });

    void this.auditLogsService.log({
      tenantId, userId: requester.sub, action: 'SCHEDULED_RIDE_CREATED',
      resource: 'corridas_agendadas', resourceId: salvo.id, ip,
      metadata: { actorRole: requester.role, passageiroId: passageiro.id, agendadoPara: agendadoPara.toISOString(), cotacaoId: cotacao.id, valorCotado: Number(cotacao.total) },
    });
    return this.paraViewPassageiro(salvo);
  }

  async listarDoPassageiro(requester: RequestingUser): Promise<AgendamentoPassageiroView[]> {
    const passageiro = await this.passageiroDoJwt(requester);
    const agendadas = await this.repo.find({
      where: { tenantId: passageiro.tenantId, passageiroId: passageiro.id },
      order: { data: 'DESC', hora: 'DESC' },
      take: 100,
    });
    return agendadas.map((a) => this.paraViewPassageiro(a));
  }

  async cancelarPeloPassageiro(id: string, requester: RequestingUser, ip?: string): Promise<AgendamentoPassageiroView> {
    const passageiro = await this.passageiroDoJwt(requester);
    const atual = await this.repo.findOne({ where: { id, tenantId: passageiro.tenantId, passageiroId: passageiro.id } });
    // Agendamento de outro passageiro = 404 (não confirma que existe).
    if (!atual) throw new NotFoundException('Agendamento não encontrado');
    const claim = await this.repo.update(
      { id, passageiroId: passageiro.id, status: In(STATUS_CANCELAVEIS), corridaId: IsNull() },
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
    return this.paraViewPassageiro({ ...atual, status: StatusAgendamento.CANCELADA });
  }

  private paraViewPassageiro(a: CorridaAgendada): AgendamentoPassageiroView {
    const status = a.status ?? StatusAgendamento.AGENDADA;
    return {
      id: a.id,
      status,
      agendadoPara: a.agendadoPara ?? null,
      data: a.data, hora: a.hora,
      origem: a.origem, destino: a.destino,
      paradas: a.paradas ?? [],
      categoriaId: a.categoriaId ?? null,
      categoria: a.categoria ?? null,
      pagamentoMetodo: a.pagamentoMetodo ?? null,
      valorCotado: a.valorCotado != null ? Number(a.valorCotado) : null,
      corridaId: a.corridaId ?? null,
      podeCancelar: STATUS_CANCELAVEIS.includes(status) && !a.corridaId,
    };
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

      // RN-078 — agendamento do app leva pontos, paradas, categoria, pagamento
      // e cupom, e a corrida herda o preço travado na cotação do agendamento.
      // Agendamento do painel (só texto) segue como antes.
      const doApp = agendada.cotacaoId != null && agendada.origemLat != null;
      const dadosCorrida = {
        tenantId: agendada.tenantId,
        passageiroId: agendada.passageiroId,
        origemEndereco: agendada.origem,
        destinoEndereco: agendada.destino,
        pagamentoMetodo: doApp && agendada.pagamentoMetodo ? (agendada.pagamentoMetodo as PagamentoMetodo) : PagamentoMetodo.DINHEIRO,
        serviceOptionIds: agendada.serviceOptionIds ?? undefined,
        observacaoPassageiro: agendada.observacao ?? undefined,
        anexos: agendada.anexos ?? undefined,
        ...(doApp ? {
          origemLat: Number(agendada.origemLat), origemLng: Number(agendada.origemLng),
          destinoLat: Number(agendada.destinoLat), destinoLng: Number(agendada.destinoLng),
          paradas: (agendada.paradas ?? []).map((p) => ({ endereco: p.endereco ?? '', lat: p.lat, lng: p.lng })),
          categoriaId: agendada.categoriaId ?? undefined,
          cupomCodigo: agendada.cupomCodigo ?? undefined,
        } : {}),
      };
      const corrida = doApp
        ? await this.corridasService.create(dadosCorrida, undefined, undefined, {
          cotacaoId: agendada.cotacaoId, valorCotado: agendada.valorCotado != null ? Number(agendada.valorCotado) : null,
        })
        : await this.corridasService.create(dadosCorrida);
      await this.repo.update(agendada.id, { corridaId: corrida.id });
      if (doApp && agendada.cotacaoId) {
        await this.cotacoes.vincularCorrida(agendada.cotacaoId, corrida.id).catch((e: Error) =>
          this.logger.warn(`Cotação ${agendada.cotacaoId} não vinculada à corrida ${corrida.id}: ${e.message}`));
      }
    } catch (err) {
      // Erro transiente — devolve o agendamento pra fila (sem corrida vinculada)
      // e propaga; o scheduler loga o erro por agendamento.
      await this.repo.update(agendada.id, { status: StatusAgendamento.AGENDADA });
      throw err;
    }
  }
}
