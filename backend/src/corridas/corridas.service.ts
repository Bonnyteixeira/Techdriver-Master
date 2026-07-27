import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Corrida, CorridaStatus, CancelamentoMotivo } from './entities/corrida.entity';
import { CreateCorridaDto } from './dto/create-corrida.dto';
import { UpdateCorridaDto } from './dto/update-corrida.dto';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { EmailService } from '../email/email.service';
import { PricingRulesService } from '../pricing-rules/pricing-rules.service';
import { BillingPlansService } from '../billing-plans/billing-plans.service';
import { TenantsService } from '../tenants/tenants.service';
import { MASTER_ROLES, Role } from '../roles/roles.enum';

const DIAS_SEMANA_ISO = ['', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];

export interface RequestingUser {
  tenantId?: string;
  role: Role;
}

// Ordem canônica do ciclo de vida (ver CLAUDE.md). MOTORISTA_ACEITO, EM_ANDAMENTO,
// FINALIZADA e CANCELADA só podem ser atingidos pelos endpoints dedicados
// (aceitar/iniciar/finalizar/cancelar), que aplicam efeitos colaterais obrigatórios
// (cálculo de tarifa/comissão, e-mails, motoristaId). PATCH /:id/status (atualizarStatus)
// é de uso genérico só para os estados de transição "sem efeito colateral" abaixo.
const LIFECYCLE_ORDER = [
  CorridaStatus.SOLICITADA,
  CorridaStatus.BUSCANDO_MOTORISTA,
  CorridaStatus.MOTORISTA_ACEITO,
  CorridaStatus.MOTORISTA_A_CAMINHO,
  CorridaStatus.MOTORISTA_CHEGOU,
  CorridaStatus.EM_ANDAMENTO,
  CorridaStatus.FINALIZADA,
];
const GENERIC_STATUS_TARGETS = [CorridaStatus.BUSCANDO_MOTORISTA, CorridaStatus.MOTORISTA_A_CAMINHO, CorridaStatus.MOTORISTA_CHEGOU];

@Injectable()
export class CorridasService {
  constructor(
    @InjectRepository(Corrida)
    private readonly corridasRepository: Repository<Corrida>,
    @InjectRepository(Motorista)
    private readonly motoristasRepository: Repository<Motorista>,
    @InjectRepository(Passageiro)
    private readonly passageirosRepository: Repository<Passageiro>,
    private readonly emailService: EmailService,
    private readonly pricingRulesService: PricingRulesService,
    private readonly billingPlansService: BillingPlansService,
    private readonly tenantsService: TenantsService,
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

    // RN: contadores de "corridas realizadas" e "última corrida" exibidos nos
    // módulos Motoristas/Passageiros vêm daqui — única transição que fecha
    // uma corrida de verdade (increment em SQL pra evitar race condition).
    await this.passageirosRepository.increment({ id: corrida.passageiroId }, 'totalRides', 1);
    await this.passageirosRepository.update(corrida.passageiroId, { lastRideAt: finalizadoAt });

    if (corrida.motoristaId) {
      const motorista = await this.motoristasRepository.findOne({ where: { id: corrida.motoristaId } });
      if (motorista) {
        await this.motoristasRepository.increment({ id: corrida.motoristaId }, 'totalRides', 1);
        await this.motoristasRepository.update(corrida.motoristaId, { lastRideAt: finalizadoAt });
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

  async atualizarStatus(id: string, status: CorridaStatus, requester: RequestingUser): Promise<Corrida> {
    const corrida = await this.findOne(id);
    if (!MASTER_ROLES.includes(requester.role) && corrida.tenantId !== requester.tenantId) {
      throw new ForbiddenException('Acesso negado a corrida de outro tenant');
    }
    if (!GENERIC_STATUS_TARGETS.includes(status)) {
      throw new BadRequestException(
        `Transição para ${status} deve usar o endpoint dedicado (aceitar/iniciar/finalizar/cancelar), não PATCH /:id/status`,
      );
    }
    const currentIndex = LIFECYCLE_ORDER.indexOf(corrida.status);
    const targetIndex = LIFECYCLE_ORDER.indexOf(status);
    if (currentIndex === -1 || targetIndex !== currentIndex + 1) {
      throw new BadRequestException(`Corrida não pode ir de ${corrida.status} para ${status}`);
    }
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

  // Agregação real pro Mapa de Calor — sem entidade nova (ver doc/ROADMAP.md). "Região"
  // é a franquia (tenant) real, não sub-áreas fictícias (Centro/Zona Norte/...) que o
  // protótipo antigo inventava: nada no banco hoje guarda coordenada de bairro/zona.
  // Corridas não têm categoria vinculada (só o veículo, num enum diferente do real
  // ServiceCategory) — por isso não existe filtro de categoria aqui.
  async getHeatmapData(params: { tenantId?: string; dataInicial?: string; dataFinal?: string; status?: CorridaStatus }) {
    const base = this.corridasRepository
      .createQueryBuilder('c')
      .where('c.origem_lat IS NOT NULL AND c.origem_lng IS NOT NULL');
    if (params.tenantId) base.andWhere('c.tenant_id = :tenantId', { tenantId: params.tenantId });
    if (params.dataInicial) base.andWhere('c.created_at >= :di', { di: params.dataInicial });
    if (params.dataFinal) base.andWhere('c.created_at <= :df', { df: params.dataFinal });
    if (params.status) base.andWhere('c.status = :status', { status: params.status });

    // Pontos do blob de calor: amostra recente (o HeatmapLayer do Google não precisa de
    // cada corrida pra desenhar a densidade — os totais abaixo, esses sim, são exatos).
    const pointsRaw = await base
      .clone()
      .select('c.origem_lat', 'lat')
      .addSelect('c.origem_lng', 'lng')
      .orderBy('c.created_at', 'DESC')
      .limit(4000)
      .getRawMany();
    const points = pointsRaw.map((p) => ({ lat: Number(p.lat), lng: Number(p.lng), weight: 1 }));

    const porFranquiaRaw = await base
      .clone()
      .select('c.tenant_id', 'tenantId')
      .addSelect('COUNT(*)', 'corridas')
      .addSelect("COUNT(*) FILTER (WHERE c.status = 'FINALIZADA')", 'finalizadas')
      .addSelect("COUNT(*) FILTER (WHERE c.status = 'CANCELADA')", 'canceladas')
      .addSelect('COUNT(DISTINCT c.motorista_id)', 'motoristasEnvolvidos')
      .addSelect('COUNT(DISTINCT c.passageiro_id)', 'passageirosEnvolvidos')
      .addSelect('AVG(c.origem_lat)', 'centroLat')
      .addSelect('AVG(c.origem_lng)', 'centroLng')
      .groupBy('c.tenant_id')
      .getRawMany();

    const picoHorasRaw = await base
      .clone()
      .select('c.tenant_id', 'tenantId')
      .addSelect('EXTRACT(HOUR FROM c.created_at)', 'hora')
      .addSelect('COUNT(*)', 'total')
      .groupBy('c.tenant_id, hora')
      .getRawMany();
    const horasPorTenant = new Map<string, { hora: number; total: number }[]>();
    for (const r of picoHorasRaw) {
      const lista = horasPorTenant.get(r.tenantId) ?? [];
      lista.push({ hora: Number(r.hora), total: Number(r.total) });
      horasPorTenant.set(r.tenantId, lista);
    }

    const picoDiaRaw = await base
      .clone()
      .select("TO_CHAR(c.created_at, 'ID')", 'diaIso')
      .addSelect('COUNT(*)', 'total')
      .groupBy("TO_CHAR(c.created_at, 'ID')")
      .orderBy('total', 'DESC')
      .limit(1)
      .getRawOne();
    const diaMaisMovimentado = picoDiaRaw ? DIAS_SEMANA_ISO[Number(picoDiaRaw.diaIso)] : null;

    const tenantIds = porFranquiaRaw.map((r) => r.tenantId).filter(Boolean);
    const tenants = await this.tenantsService.findByIds(tenantIds);
    const nomes = new Map(tenants.map((t) => [t.id, t.name]));

    const franquias = porFranquiaRaw.map((r) => {
      const horas = (horasPorTenant.get(r.tenantId) ?? []).sort((a, b) => b.total - a.total).slice(0, 3);
      return {
        tenantId: r.tenantId,
        nome: nomes.get(r.tenantId) ?? 'Franquia removida',
        corridas: Number(r.corridas),
        finalizadas: Number(r.finalizadas),
        canceladas: Number(r.canceladas),
        motoristasEnvolvidos: Number(r.motoristasEnvolvidos),
        passageirosEnvolvidos: Number(r.passageirosEnvolvidos),
        centro: { lat: Number(r.centroLat), lng: Number(r.centroLng) },
        horariosPico: horas.map((h) => `${String(h.hora).padStart(2, '0')}h`),
      };
    }).sort((a, b) => b.corridas - a.corridas);

    return { points, franquias, diaMaisMovimentado };
  }
}
