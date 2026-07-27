import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PassengerDisciplinaryAction, PassengerDisciplinaryActionType } from './entities/passenger-disciplinary-action.entity';
import { CreatePassengerDisciplinaryActionDto } from './dto/create-passenger-disciplinary-action.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PassageirosService, RequestingUser } from './passageiros.service';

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
  async create(dto: CreatePassengerDisciplinaryActionDto, requester: RequestingUser): Promise<PassengerDisciplinaryAction> {
    const passageiro = await this.passageirosService.findOne(dto.passageiroId);
    const acao = this.repo.create({
      tenantId: passageiro.tenantId,
      passageiroId: dto.passageiroId,
      tipo: dto.tipo,
      motivo: dto.motivo,
      observacoes: dto.observacoes ?? null,
      dataInicial: dto.dataInicial ? new Date(dto.dataInicial) : new Date(),
      dataFinal: dto.dataFinal ? new Date(dto.dataFinal) : null,
    });
    const saved = await this.repo.save(acao);

    if (dto.tipo === PassengerDisciplinaryActionType.SUSPENSAO) {
      await this.passageirosService.suspend(dto.passageiroId, dto.motivo, requester);
    } else if (dto.tipo === PassengerDisciplinaryActionType.BLOQUEIO_PERMANENTE) {
      await this.passageirosService.block(dto.passageiroId, dto.motivo, requester);
    } else {
      void this.auditLogsService.log({
        tenantId: passageiro.tenantId,
        userId: requester.sub,
        action: dto.tipo,
        resource: 'passageiro',
        resourceId: dto.passageiroId,
        metadata: { descricao: `${dto.tipo} aplicada a ${passageiro.name}: ${dto.motivo}` },
      });
    }
    return saved;
  }
}
