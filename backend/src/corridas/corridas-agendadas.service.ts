import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CorridaAgendada, StatusAgendamento } from './entities/corrida-agendada.entity';
import { CreateCorridaAgendadaDto } from './dto/create-corrida-agendada.dto';
import { UpdateCorridaAgendadaDto } from './dto/update-corrida-agendada.dto';
import { CorridasService } from './corridas.service';
import { PagamentoMetodo } from './entities/corrida.entity';
import { PassageirosService } from '../passageiros/passageiros.service';
import { MotoristasService } from '../motoristas/motoristas.service';

export interface CorridaAgendadaView extends CorridaAgendada {
  passageiroNome: string;
  motoristaNome: string | null;
}

@Injectable()
export class CorridasAgendadasService {
  constructor(
    @InjectRepository(CorridaAgendada)
    private readonly repo: Repository<CorridaAgendada>,
    private readonly corridasService: CorridasService,
    private readonly passageirosService: PassageirosService,
    private readonly motoristasService: MotoristasService,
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
    const agendadas = await this.repo.find({ where, order: { data: 'DESC', hora: 'DESC' } });
    return this.withNomes(agendadas);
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
