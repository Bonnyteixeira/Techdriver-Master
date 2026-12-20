import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PassengerDisciplinaryAction, PassengerDisciplinaryActionType } from './entities/passenger-disciplinary-action.entity';
import { CreatePassengerDisciplinaryActionDto } from './dto/create-passenger-disciplinary-action.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PassageirosService, RequestingUser } from './passageiros.service';
import { MASTER_ROLES } from '../roles/roles.enum';

export interface PassengerDisciplinaryActionView extends PassengerDisciplinaryAction {
  passageiroNome: string;
}

@Injectable()
export class PassengerDisciplinaryService {
  constructor(
    @InjectRepository(PassengerDisciplinaryAction)
    private readonly repo: Repository<PassengerDisciplinaryAction>,
    private readonly auditLogsService: AuditLogsService,
    private readonly passageirosService: PassageirosService,
  ) {}

  async list(tenantId: string | null): Promise<PassengerDisciplinaryActionView[]> {
    const where = tenantId ? { tenantId } : {};
    const acoes = await this.repo.find({ where, order: { createdAt: 'DESC' } });
    const ids = [...new Set(acoes.map((a) => a.passageiroId))];
    const passageiros = await Promise.all(ids.map((id) => this.passageirosService.findOne(id).catch(() => null)));
    const nomes = new Map(passageiros.filter(Boolean).map((p) => [p!.id, p!.name]));
    return acoes.map((a) => ({ ...a, passageiroNome: nomes.get(a.passageiroId) ?? '—' }));
  }

  // ADVERTENCIA só registra histórico. SUSPENSAO/BLOQUEIO_PERMANENTE também
  // aplicam o status real do Passageiro (PassageirosService.suspend()/block())
  // e já registram a própria atividade lá — evita duplicar no histórico.
  // Hardening P-05: a ordem antiga persistia a ação disciplinar ANTES de
  // validar tenant/permissão — uma advertência cross-tenant ficava gravada
  // (confirmado ao vivo). Agora: valida acesso ao tenant (findOne com
  // requester → 403) e a autoridade pro tipo de ação, APLICA o efeito
  // (suspend/block, que também validam) e só então persiste — tudo numa
  // transação. Espelha o M-09 do módulo Motoristas.
  async create(dto: CreatePassengerDisciplinaryActionDto, requester: RequestingUser): Promise<PassengerDisciplinaryAction> {
    const passageiro = await this.passageirosService.findOne(dto.passageiroId, requester);

    if (dto.tipo === PassengerDisciplinaryActionType.BLOQUEIO_PERMANENTE && !MASTER_ROLES.includes(requester.role)) {
      throw new ForbiddenException('Somente a Matriz pode aplicar bloqueio permanente');
    }

    return this.repo.manager.transaction(async (manager) => {
      const repoTx = manager.getRepository(PassengerDisciplinaryAction);

      if (dto.tipo === PassengerDisciplinaryActionType.SUSPENSAO) {
        await this.passageirosService.suspend(dto.passageiroId, dto.motivo, requester);
      } else if (dto.tipo === PassengerDisciplinaryActionType.BLOQUEIO_PERMANENTE) {
        await this.passageirosService.block(dto.passageiroId, dto.motivo, requester);
      }

      const saved = await repoTx.save(repoTx.create({
        tenantId: passageiro.tenantId,
        passageiroId: dto.passageiroId,
        tipo: dto.tipo,
        motivo: dto.motivo,
        observacoes: dto.observacoes ?? null,
        dataInicial: dto.dataInicial ? new Date(dto.dataInicial) : new Date(),
        dataFinal: dto.dataFinal ? new Date(dto.dataFinal) : null,
      }));

      if (dto.tipo === PassengerDisciplinaryActionType.ADVERTENCIA) {
        void this.auditLogsService.log({
          tenantId: passageiro.tenantId,
          userId: requester.sub,
          action: dto.tipo,
          resource: 'passageiro',
          resourceId: dto.passageiroId,
          metadata: { descricao: `Advertência aplicada a ${passageiro.name}`, motivo: dto.motivo },
        });
      }
      return saved;
    });
  }
}
