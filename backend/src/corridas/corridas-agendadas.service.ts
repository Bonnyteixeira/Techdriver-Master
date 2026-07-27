import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, Repository } from 'typeorm';
import { CorridaAgendada, StatusAgendamento } from './entities/corrida-agendada.entity';
import { CreateCorridaAgendadaDto } from './dto/create-corrida-agendada.dto';
import { UpdateCorridaAgendadaDto } from './dto/update-corrida-agendada.dto';
import { CorridasService } from './corridas.service';
import { PagamentoMetodo } from './entities/corrida.entity';

@Injectable()
export class CorridasAgendadasService {
  constructor(
    @InjectRepository(CorridaAgendada)
    private readonly repo: Repository<CorridaAgendada>,
    private readonly corridasService: CorridasService,
  ) {}

  async list(tenantId?: string): Promise<CorridaAgendada[]> {
    const where = tenantId ? { tenantId } : {};
    return this.repo.find({ where, order: { data: 'DESC', hora: 'DESC' } });
  }

  async findOne(id: string): Promise<CorridaAgendada> {
    const agendada = await this.repo.findOne({ where: { id } });
    if (!agendada) throw new NotFoundException('Agendamento não encontrado');
    return agendada;
  }

  async create(dto: CreateCorridaAgendadaDto): Promise<CorridaAgendada> {
    const agendada = this.repo.create({ ...dto, categoria: dto.categoria ?? null, motoristaId: dto.motoristaId ?? null });
    return this.repo.save(agendada);
  }

  async update(id: string, dto: UpdateCorridaAgendadaDto): Promise<CorridaAgendada> {
    await this.findOne(id);
    await this.repo.update(id, dto);
    return this.findOne(id);
  }

  async cancel(id: string): Promise<CorridaAgendada> {
    await this.findOne(id);
    await this.repo.update(id, { status: StatusAgendamento.CANCELADA });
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
      .getMany();
  }

  // Dispara a Corrida real (SOLICITADA) e vincula o agendamento a ela.
  async dispatch(agendada: CorridaAgendada): Promise<void> {
    const corrida = await this.corridasService.create({
      tenantId: agendada.tenantId,
      passageiroId: agendada.passageiroId,
      origemEndereco: agendada.origem,
      destinoEndereco: agendada.destino,
      pagamentoMetodo: PagamentoMetodo.DINHEIRO,
    });
    await this.repo.update(agendada.id, { status: StatusAgendamento.EM_EXECUCAO, corridaId: corrida.id });
  }
}
