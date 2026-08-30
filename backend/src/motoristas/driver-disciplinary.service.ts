import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DriverDisciplinaryAction, DisciplinaryActionType } from './entities/driver-disciplinary-action.entity';
import { CreateDisciplinaryActionDto } from './dto/create-disciplinary-action.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MotoristasService, RequestingUser } from './motoristas.service';
import { MASTER_ROLES } from '../roles/roles.enum';

export interface DisciplinaryActionView extends DriverDisciplinaryAction {
  motoristaNome: string;
}

@Injectable()
export class DriverDisciplinaryService {
  constructor(
    @InjectRepository(DriverDisciplinaryAction)
    private readonly repo: Repository<DriverDisciplinaryAction>,
    private readonly auditLogsService: AuditLogsService,
    private readonly motoristasService: MotoristasService,
  ) {}

  async list(tenantId: string | null): Promise<DisciplinaryActionView[]> {
    const where = tenantId ? { tenantId } : {};
    const acoes = await this.repo.find({ where, order: { createdAt: 'DESC' } });
    const motoristaIds = [...new Set(acoes.map((a) => a.motoristaId))];
    const motoristas = await Promise.all(motoristaIds.map((id) => this.motoristasService.findOne(id).catch(() => null)));
    const nomeMotorista = new Map(motoristas.filter(Boolean).map((m) => [m!.id, m!.name]));
    return acoes.map((a) => ({ ...a, motoristaNome: nomeMotorista.get(a.motoristaId) ?? '—' }));
  }

  // ADVERTENCIA só registra histórico. SUSPENSAO/BLOQUEIO_PERMANENTE também
  // aplicam o status real no Motorista (MotoristasService.suspend()/block() —
  // mesma fonte de verdade usada pelas rotas PATCH /motoristas/:id/suspend|block),
  // pra não deixar a tela de Disciplina divergente do status exibido em Listagem.
  // Hardening M-09: a ordem antiga persistia a ação disciplinar ANTES de
  // validar tenant/permissão — uma advertência cross-tenant ficava gravada
  // mesmo quando a operação deveria ter sido barrada (confirmado ao vivo).
  // Agora: valida acesso ao tenant (findOne com requester → 403), valida a
  // autoridade pro tipo de ação, APLICA o efeito no motorista (suspend/block,
  // que também validam) e só então persiste o registro — tudo numa transação,
  // então uma falha em qualquer etapa não deixa nada gravado.
  async create(dto: CreateDisciplinaryActionDto, requester: RequestingUser): Promise<DriverDisciplinaryAction> {
    const motorista = await this.motoristasService.findOne(dto.motoristaId, requester);

    // BLOQUEIO_PERMANENTE via Disciplina precisa da mesma autoridade que
    // PATCH /motoristas/:id/block (MASTER/SUPER-only) — senão um TENANT_ADMIN
    // bloquearia permanentemente por esta porta lateral.
    if (dto.tipo === DisciplinaryActionType.BLOQUEIO_PERMANENTE && !MASTER_ROLES.includes(requester.role)) {
      throw new ForbiddenException('Somente a Matriz pode aplicar bloqueio permanente');
    }

    return this.repo.manager.transaction(async (manager) => {
      const repoTx = manager.getRepository(DriverDisciplinaryAction);

      if (dto.tipo === DisciplinaryActionType.SUSPENSAO) {
        await this.motoristasService.suspend(dto.motoristaId, dto.motivo, requester);
      } else if (dto.tipo === DisciplinaryActionType.BLOQUEIO_PERMANENTE) {
        await this.motoristasService.block(dto.motoristaId, dto.motivo, requester);
      }

      const saved = await repoTx.save(repoTx.create({
        tenantId: motorista.tenantId,
        motoristaId: dto.motoristaId,
        tipo: dto.tipo,
        motivo: dto.motivo,
        observacoes: dto.observacoes ?? null,
        dataInicial: dto.dataInicial ? new Date(dto.dataInicial) : new Date(),
        dataFinal: dto.dataFinal ? new Date(dto.dataFinal) : null,
      }));

      // SUSPENSAO/BLOQUEIO já registram a própria atividade em suspend()/block()
      // — só ADVERTENCIA precisa logar aqui pra não duplicar no histórico.
      if (dto.tipo === DisciplinaryActionType.ADVERTENCIA) {
        void this.auditLogsService.log({
          tenantId: motorista.tenantId,
          userId: requester.sub,
          action: dto.tipo,
          resource: 'motorista',
          resourceId: dto.motoristaId,
          metadata: { descricao: `${dto.tipo} aplicada a ${motorista.name}: ${dto.motivo}` },
        });
      }
      return saved;
    });
  }
}
