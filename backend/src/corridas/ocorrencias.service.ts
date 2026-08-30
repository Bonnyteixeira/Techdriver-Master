import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Ocorrencia, StatusOcorrencia } from './entities/ocorrencia.entity';
import { CreateOcorrenciaDto } from './dto/create-ocorrencia.dto';
import { CorridasService } from './corridas.service';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

export interface OcorrenciaView extends Ocorrencia {
  corridaCodigo: string;
  motoristaId: string | null;
  motoristaNome: string | null;
  passageiroId: string | null;
  passageiroNome: string | null;
}

// C-01/C-02 (hardening): papéis Matriz (ADMIN_ROLES) operam em qualquer tenant;
// papéis de franquia ficam travados no próprio tenant. Mesmo padrão de
// custom-services / notification-campaigns / dispatch.
export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

function assertTenantAccess(resourceTenantId: string | null | undefined, requester: RequestingUser): void {
  if (ADMIN_ROLES.includes(requester.role)) return;
  if ((resourceTenantId ?? null) !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a recurso de outro tenant');
  }
}

@Injectable()
export class OcorrenciasService {
  constructor(
    @InjectRepository(Ocorrencia)
    private readonly repo: Repository<Ocorrencia>,
    private readonly corridasService: CorridasService,
    private readonly motoristasService: MotoristasService,
    private readonly passageirosService: PassageirosService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private async withDetalhes(ocorrencias: Ocorrencia[]): Promise<OcorrenciaView[]> {
    const corridaIds = [...new Set(ocorrencias.map((o) => o.corridaId))];
    const corridas = await Promise.all(corridaIds.map((id) => this.corridasService.findOne(id).catch(() => null)));
    const corridaPorId = new Map(corridas.filter(Boolean).map((c) => [c!.id, c!]));

    const motoristaIds = [...new Set(corridas.filter(Boolean).map((c) => c!.motoristaId).filter((v): v is string => !!v))];
    const passageiroIds = [...new Set(corridas.filter(Boolean).map((c) => c!.passageiroId))];
    const [motoristas, passageiros] = await Promise.all([
      Promise.all(motoristaIds.map((id) => this.motoristasService.findOne(id).catch(() => null))),
      Promise.all(passageiroIds.map((id) => this.passageirosService.findOne(id).catch(() => null))),
    ]);
    const nomeMotorista = new Map(motoristas.filter(Boolean).map((m) => [m!.id, m!.name]));
    const nomePassageiro = new Map(passageiros.filter(Boolean).map((p) => [p!.id, p!.name]));

    return ocorrencias.map((o) => {
      const corrida = corridaPorId.get(o.corridaId);
      return {
        ...o,
        corridaCodigo: corrida ? `#${corrida.id.slice(0, 8).toUpperCase()}` : '—',
        motoristaId: corrida?.motoristaId ?? null,
        motoristaNome: corrida?.motoristaId ? (nomeMotorista.get(corrida.motoristaId) ?? '—') : null,
        passageiroId: corrida?.passageiroId ?? null,
        passageiroNome: corrida ? (nomePassageiro.get(corrida.passageiroId) ?? '—') : null,
      };
    });
  }

  async list(tenantId?: string): Promise<OcorrenciaView[]> {
    const where = tenantId ? { tenantId } : {};
    // 2ª passada (verificação): teto defensivo — nenhuma listagem do módulo
    // devolve a tabela inteira.
    const ocorrencias = await this.repo.find({ where, order: { createdAt: 'DESC' }, take: 500 });
    return this.withDetalhes(ocorrencias);
  }

  async create(dto: CreateOcorrenciaDto, requester: RequestingUser, ip?: string): Promise<Ocorrencia> {
    // C-02 (hardening): a corrida precisa estar no escopo autorizado do
    // requester — antes, findOne era chamado sem requester e uma franquia
    // registrava ocorrência contra corrida de outra franquia. Checagem própria
    // (ADMIN_ROLES bypassa) porque este sub-controller libera papéis funcionais
    // da Matriz (SUPPORT_ADMIN) que não têm tenantId.
    const corrida = await this.corridasService.findOne(dto.corridaId);
    assertTenantAccess(corrida.tenantId, requester);
    const ocorrencia = await this.repo.save(
      this.repo.create({ ...dto, tenantId: corrida.tenantId, anexos: dto.anexos ?? null }),
    );
    void this.auditLogsService.log({
      tenantId: corrida.tenantId, userId: requester.sub, action: 'OCCURRENCE_CREATED',
      resource: 'ocorrencias', resourceId: ocorrencia.id, ip,
      metadata: { actorRole: requester.role, corridaId: dto.corridaId, tipo: dto.tipo },
    });
    return ocorrencia;
  }

  async updateStatus(id: string, status: StatusOcorrencia, requester: RequestingUser, ip?: string): Promise<Ocorrencia> {
    const existente = await this.repo.findOne({ where: { id } });
    if (!existente) throw new NotFoundException('Ocorrência não encontrada');
    // C-02 (hardening): sem esta checagem, uma franquia alterava o status de
    // qualquer ocorrência da rede só sabendo o UUID.
    assertTenantAccess(existente.tenantId, requester);
    await this.repo.update(id, { status });
    void this.auditLogsService.log({
      tenantId: existente.tenantId, userId: requester.sub, action: 'OCCURRENCE_STATUS_CHANGED',
      resource: 'ocorrencias', resourceId: id, ip,
      metadata: { actorRole: requester.role, oldValue: existente.status, newValue: status },
    });
    return (await this.repo.findOne({ where: { id } }))!;
  }
}
