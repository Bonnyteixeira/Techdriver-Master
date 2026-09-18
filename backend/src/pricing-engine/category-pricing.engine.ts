import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { PricingRulesService } from '../pricing-rules/pricing-rules.service';
import { DynamicFaresService } from '../dynamic-fares/dynamic-fares.service';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { isCustomServiceCompativelComCategoria } from '../custom-services/custom-service-compatibility';
import { isCustomServiceDisponivelNaArea } from '../custom-services/custom-service-geo';
import { calcularValorServicoPersonalizado } from '../custom-services/custom-service-pricing';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { Tenant } from '../tenants/entities/tenant.entity';

// ─── CAT-04 — motor único de cálculo de tarifa ─────────────────────────────
//
// Antes desta engine existiam TRÊS fórmulas divergentes: o simulador do
// formulário de categoria (client-side, sem piso mínimo, sem dinâmica), o
// endpoint GET /service-categories/:id/simulate (com piso, sem dinâmica) e o
// cálculo real da corrida (PricingRule → fallback categoria → dinâmica →
// serviços). Agora TODOS passam por aqui: estimativa pré-corrida, cards do
// motorista, fechamento e os dois simuladores do painel.
//
// Ordem de resolução da tarifa base (RN-MON-002 — cada tenant define sua
// estratégia): PricingRule ativa do tenant  →  senão a ServiceCategory
// (base + km + minuto, com piso no minimumFare)  →  senão 0.

export type FonteTarifaBase = 'PRICING_RULE' | 'CATEGORY' | 'NONE';

export interface CategoryFareInput {
  tenantId: string;
  distanceKm: number;
  timeMin: number;
  /** Categoria da corrida já resolvida (ou null quando o fluxo não escolhe categoria). */
  category: ServiceCategory | null;
  serviceOptionIds?: string[] | null;
  /** Momento de referência pra Tarifa Dinâmica (default: agora). */
  at?: Date;
  /** Achado 7 — pontos da corrida pro escopo geográfico das regras dinâmicas. */
  origem?: { lat: number; lng: number } | null;
  destino?: { lat: number; lng: number } | null;
}

export interface CategoryFareResult {
  tarifaBase: number;
  acrescimoPercentual: number;
  /** Achado 6 — componente FIXO do acréscimo dinâmico (R$), somado por fora do multiplicador. */
  acrescimoFixo: number;
  taxasAdicionais: number;
  totalServicos: number;
  total: number;
  servicosSolicitados: CustomService[];
  breakdown: {
    fonte: FonteTarifaBase;
    baseFare: number;
    distanceCharge: number;
    timeCharge: number;
    minimumApplied: boolean;
  };
}

@Injectable()
export class CategoryPricingEngine {
  constructor(
    private readonly pricingRulesService: PricingRulesService,
    private readonly dynamicFaresService: DynamicFaresService,
    @InjectRepository(CustomService)
    private readonly customServicesRepo: Repository<CustomService>,
    @InjectRepository(Tenant)
    private readonly tenantsRepo: Repository<Tenant>,
  ) {}

  async computeFare(input: CategoryFareInput): Promise<CategoryFareResult> {
    const at = input.at ?? new Date();
    const km = Math.max(0, Number(input.distanceKm) || 0);
    const min = Math.max(0, Number(input.timeMin) || 0);
    const categoriaId = input.category?.id ?? null;

    // ── Serviços personalizados solicitados, filtrados pela compatibilidade
    // REAL com a categoria (config.compatibilidade.categoriasPermitidas) —
    // nunca pelo agrupamento visual custom_services.categoria_id (CAT-01).
    //
    // Gate Final (Achado A — CRÍTICO) — o `find()` abaixo não filtrava por
    // `tenantId`: uma corrida do tenant T1 podia anexar o id de um
    // CustomService do tenant T2 e ser cobrada/creditada com o preço e o
    // split configurados por T2 (provado ao vivo: R$777, split 99% franquia
    // creditado na carteira ERRADA). Um id de outro tenant agora
    // simplesmente não é encontrado — cai fora de `servicosSolicitados`
    // silenciosamente (sem 404/erro que confirmasse a um passageiro
    // malicioso que o id existe em outro tenant).
    const encontrados = input.serviceOptionIds?.length
      ? await this.customServicesRepo.find({ where: { id: In(input.serviceOptionIds), tenantId: input.tenantId } })
      : [];
    const tenant = encontrados.length ? await this.tenantsRepo.findOne({ where: { id: input.tenantId } }) : null;
    const servicosSolicitados = encontrados.filter((s) =>
      isCustomServiceCompativelComCategoria(s, categoriaId) &&
      isCustomServiceDisponivelNaArea(s, { cidade: tenant?.city ?? null, estado: tenant?.state ?? null }),
    );

    // ── Tarifa base — fonte única (calculada ANTES dos serviços: o tipo
    // PERCENTUAL precisa da tarifa base já resolvida — Achado 2).
    const ruleFare = await this.pricingRulesService.calculateFare(input.tenantId, km, min);
    let fonte: FonteTarifaBase = 'NONE';
    let baseFare = 0;
    let distanceCharge = 0;
    let timeCharge = 0;
    let minimumApplied = false;
    let tarifaBase = 0;

    if (ruleFare != null) {
      fonte = 'PRICING_RULE';
      tarifaBase = ruleFare;
    } else if (input.category) {
      fonte = 'CATEGORY';
      baseFare = Number(input.category.baseFare) || 0;
      distanceCharge = +(km * (Number(input.category.pricePerKm) || 0)).toFixed(2);
      timeCharge = +(min * (Number(input.category.pricePerMinute) || 0)).toFixed(2);
      const bruto = baseFare + distanceCharge + timeCharge;
      const piso = Number(input.category.minimumFare) || 0;
      minimumApplied = bruto < piso;
      tarifaBase = +Math.max(bruto, piso).toFixed(2);
    }

    // Gate de Correção (Achado 2) — cada serviço cobrado pela fórmula real do
    // seu `precificacao.tipo` (FIXO/PERCENTUAL/KM/MINUTO/FAIXA/DINAMICA),
    // nunca mais um valor cru único pra todos os tipos.
    const totalServicos = +servicosSolicitados
      .reduce(
        (acc, s) => acc + calcularValorServicoPersonalizado(s, { tarifaBase, distanceKm: km, timeMin: min }),
        0,
      )
      .toFixed(2);

    // ── Tarifa dinâmica — UM cálculo (Achado 8), componentes % e fixo (Achado 6),
    //    escopo geográfico (Achado 7), prioridade/soma (Achado 5).
    const dyn = await this.dynamicFaresService.calcular({
      tenantId: input.tenantId,
      at,
      categoriaId,
      origem: input.origem ?? null,
      destino: input.destino ?? null,
    });
    const acrescimoPercentual = dyn.percentual;
    const acrescimoFixo = dyn.fixo;
    const taxasAdicionais = +((tarifaBase * (acrescimoPercentual / 100)) + acrescimoFixo).toFixed(2);
    const total = +(tarifaBase + taxasAdicionais + totalServicos).toFixed(2);

    return {
      tarifaBase,
      acrescimoPercentual,
      acrescimoFixo,
      taxasAdicionais,
      totalServicos,
      total,
      servicosSolicitados,
      breakdown: { fonte, baseFare, distanceCharge, timeCharge, minimumApplied },
    };
  }
}
