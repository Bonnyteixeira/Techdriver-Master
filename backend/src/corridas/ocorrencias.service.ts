import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Ocorrencia, StatusOcorrencia } from './entities/ocorrencia.entity';
import { CreateOcorrenciaDto } from './dto/create-ocorrencia.dto';
import { CorridasService } from './corridas.service';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PassageirosService } from '../passageiros/passageiros.service';

export interface OcorrenciaView extends Ocorrencia {
  corridaCodigo: string;
  motoristaId: string | null;
  motoristaNome: string | null;
  passageiroId: string | null;
  passageiroNome: string | null;
}

@Injectable()
export class OcorrenciasService {
  constructor(
    @InjectRepository(Ocorrencia)
    private readonly repo: Repository<Ocorrencia>,
    private readonly corridasService: CorridasService,
    private readonly motoristasService: MotoristasService,
    private readonly passageirosService: PassageirosService,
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
    const ocorrencias = await this.repo.find({ where, order: { createdAt: 'DESC' } });
    return this.withDetalhes(ocorrencias);
  }

  async create(dto: CreateOcorrenciaDto): Promise<Ocorrencia> {
    const corrida = await this.corridasService.findOne(dto.corridaId);
    const ocorrencia = this.repo.create({ ...dto, tenantId: corrida.tenantId, anexos: dto.anexos ?? null });
    return this.repo.save(ocorrencia);
  }

  async updateStatus(id: string, status: StatusOcorrencia): Promise<Ocorrencia> {
    const existente = await this.repo.findOne({ where: { id } });
    if (!existente) throw new NotFoundException('Ocorrência não encontrada');
    await this.repo.update(id, { status });
    return (await this.repo.findOne({ where: { id } }))!;
  }
}
