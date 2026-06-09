import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Corrida, CorridaStatus, CancelamentoMotivo } from './entities/corrida.entity';
import { CreateCorridaDto } from './dto/create-corrida.dto';
import { UpdateCorridaDto } from './dto/update-corrida.dto';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { EmailService } from '../email/email.service';
import { PricingRulesService } from '../pricing-rules/pricing-rules.service';
import { BillingPlansService } from '../billing-plans/billing-plans.service';

@Injectable()
export class CorridasService {
  constructor(
    @InjectRepository(Corrida)
    private readonly corridasRepository: Repository<Corrida>,
    @InjectRepository(Motorista)
    private readonly motoristasRepository: Repository<Motorista>,
    private readonly emailService: EmailService,
    private readonly pricingRulesService: PricingRulesService,
    private readonly billingPlansService: BillingPlansService,
  ) {}

  async findAll(
    tenantId?: string,
    passageiroId?: string,
    motoristaId?: string,
    status?: CorridaStatus,
    page = 1,
    limit = 20,
  ) {
    const query = this.corridasRepository.createQueryBuilder('c');

    if (tenantId) query.andWhere('c.tenant_id = :tenantId', { tenantId });
    if (passageiroId) query.andWhere('c.passageiro_id = :passageiroId', { passageiroId });
    if (motoristaId) query.andWhere('c.motorista_id = :motoristaId', { motoristaId });
    if (status) query.andWhere('c.status = :status', { status });

    const total = await query.getCount();
    const data = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('c.created_at', 'DESC')
      .getMany();

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string): Promise<Corrida> {
    const corrida = await this.corridasRepository.findOne({ where: { id } });
    if (!corrida) throw new NotFoundException('Corrida não encontrada');
    return corrida;
  }

  async create(dto: CreateCorridaDto): Promise<Corrida> {
    const corrida = this.corridasRepository.create({
      ...dto,
      status: CorridaStatus.SOLICITADA,
    });
    return this.corridasRepository.save(corrida);
  }

  async update(id: string, dto: UpdateCorridaDto): Promise<Corrida> {
    await this.findOne(id);
    await this.corridasRepository.update(id, dto);
    return this.findOne(id);
  }

  async aceitar(id: string, motoristaId: string, veiculoId: string): Promise<Corrida> {
    const corrida = await this.findOne(id);
    if (corrida.status !== CorridaStatus.SOLICITADA && corrida.status !== CorridaStatus.BUSCANDO_MOTORISTA) {
      throw new BadRequestException('Corrida não pode ser aceita no status atual');
    }
    await this.corridasRepository.update(id, {
      status: CorridaStatus.MOTORISTA_ACEITO,
      motoristaId,
      veiculoId,
      aceitoAt: new Date(),
    });
    return this.findOne(id);
  }

  async iniciar(id: string): Promise<Corrida> {
    const corrida = await this.findOne(id);
    if (corrida.status !== CorridaStatus.MOTORISTA_CHEGOU) {
      throw new BadRequestException('Corrida não pode ser iniciada no status atual');
    }
    await this.corridasRepository.update(id, {
      status: CorridaStatus.EM_ANDAMENTO,
      iniciadoAt: new Date(),
    });
    return this.findOne(id);
  }

  async finalizar(id: string, distanciaKm: number, duracaoMinutos: number, valorTotal: number): Promise<Corrida> {
    const corrida = await this.findOne(id);
    if (corrida.status !== CorridaStatus.EM_ANDAMENTO) {
      throw new BadRequestException('Corrida não pode ser finalizada no status atual');
    }

    // RN-MON-002: calcular tarifa pela PricingRule do tenant (se configurada)
    const fareCalculado = await this.pricingRulesService.calculateFare(
      corrida.tenantId,
      distanciaKm,
      duracaoMinutos,
    );
    const valorFinal = fareCalculado ?? valorTotal;

    // RN-MON-001/002: divisão dinâmica pelo BillingPlan do tenant
    const { comissaoPlataforma, valorMotorista } =
      await this.billingPlansService.calculateCommission(corrida.tenantId, valorFinal);

    const finalizadoAt = new Date();
    await this.corridasRepository.update(id, {
      status: CorridaStatus.FINALIZADA,
      distanciaKm,
      duracaoMinutos,
      valorTotal: valorFinal,
      comissaoPlataforma,
      valorMotorista,
      finalizadoAt,
    });
    const corridaFinalizada = await this.findOne(id);

    if (corrida.motoristaId) {
      const motorista = await this.motoristasRepository.findOne({ where: { id: corrida.motoristaId } });
      if (motorista) {
        void this.emailService.corridaFinalizada(
          motorista.email,
          motorista.name,
          valorMotorista,
          corrida.origemEndereco,
          corrida.destinoEndereco,
          finalizadoAt,
        );
      }
    }

    return corridaFinalizada;
  }

  async cancelar(id: string, motivo: CancelamentoMotivo, descricao?: string): Promise<Corrida> {
    const corrida = await this.findOne(id);
    const isCancelable = [
      CorridaStatus.SOLICITADA,
      CorridaStatus.BUSCANDO_MOTORISTA,
      CorridaStatus.MOTORISTA_ACEITO,
      CorridaStatus.MOTORISTA_A_CAMINHO,
      CorridaStatus.MOTORISTA_CHEGOU,
    ].includes(corrida.status);

    if (!isCancelable) {
      throw new BadRequestException('Corrida não pode ser cancelada no status atual');
    }

    await this.corridasRepository.update(id, {
      status: CorridaStatus.CANCELADA,
      cancelamentoMotivo: motivo,
      cancelamentoDescricao: descricao,
      canceladoAt: new Date(),
    });
    return this.findOne(id);
  }

  async atualizarStatus(id: string, status: CorridaStatus): Promise<Corrida> {
    await this.findOne(id);
    await this.corridasRepository.update(id, { status });
    return this.findOne(id);
  }

  async getStats(tenantId?: string) {
    const query = this.corridasRepository.createQueryBuilder('c');
    if (tenantId) query.andWhere('c.tenant_id = :tenantId', { tenantId });

    const [total, emAndamento, finalizadas, canceladas] = await Promise.all([
      query.getCount(),
      query.clone().andWhere('c.status = :s', { s: CorridaStatus.EM_ANDAMENTO }).getCount(),
      query.clone().andWhere('c.status = :s', { s: CorridaStatus.FINALIZADA }).getCount(),
      query.clone().andWhere('c.status = :s', { s: CorridaStatus.CANCELADA }).getCount(),
    ]);

    const receitaResult = await query
      .clone()
      .andWhere('c.status = :s', { s: CorridaStatus.FINALIZADA })
      .select('SUM(c.valor_total)', 'total')
      .getRawOne();

    return {
      total,
      emAndamento,
      finalizadas,
      canceladas,
      receitaTotal: parseFloat(receitaResult?.total || '0'),
    };
  }
}
