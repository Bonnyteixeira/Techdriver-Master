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
import { GeofenceRulesService } from '../geofences/geofence-rules.service';

// ─── CAT-04 — motor único de cálculo de tarifa ─────────────────────────────
//
// Antes desta engine existiam TRÊS fórmulas divergentes: o simulador do
// formulário de categoria (client-side, sem piso mínimo, sem dinâmica), o
// endpoint GET /service-categories/:id/simulate (com piso, sem dinâmica) e o
// cálculo real da corrida (PricingRule → fallback categoria → dinâmica →
// serviços). Agora TODOS passam por aqui: estimativa pré-corrida, cards do
// motorista, fechamento e os dois simuladores do painel.
//
// Ordem de resolução da tarifa base (RN-044; RN-MON-002 — cada tenant define
// sua estratégia): a ServiceCategory PRECIFICADA da corrida (base + km além da
// franquia + minuto além da franquia, com piso no minimumFare)  →  senão a
// PricingRule ativa do tenant (fórmula geral, para categoria sem preço próprio
// ou fluxo sem categoria)  →  senão 0. Antes a PricingRule vinha primeiro e
// uma única regra ativa igualava o preço de TODAS as categorias do tenant.
// Sobre a base resolvida incide o multiplicador da cerca da origem
// (`Geofence.multiplicadorTarifa`), e só então a tarifa dinâmica.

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
    /** RN-044 — franquia da categoria: km/min já incluídos na bandeirada. */
    includedDistanceKm: number;
    includedTimeMinutes: number;
    /** RN-044 — multiplicador da cerca da origem (1 = nenhuma cerca com multiplicador). */
    multiplicadorCerca: number;
    cercaMultiplicadorId: string | null;
  };
}

/**
 * RN-044 — a categoria tem preço próprio quando o Franqueado preencheu ao
 * menos um componente da fórmula. Categoria toda zerada (ex.: criada só para
 * agrupar veículos) cai na PricingRule geral do tenant.
 */
export function categoriaPrecificada(category: ServiceCategory | null | undefined): boolean {
  if (!category) return false;
  return [category.baseFare, category.pricePerKm, category.pricePerMinute, category.minimumFare]
    .some((v) => (Number(v) || 0) > 0);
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
    private readonly geofenceRules: GeofenceRulesService,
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
    let fonte: FonteTarifaBase = 'NONE';
    let baseFare = 0;
    let distanceCharge = 0;
    let timeCharge = 0;
    let minimumApplied = false;
    let tarifaBase = 0;
    let includedDistanceKm = 0;
    let includedTimeMinutes = 0;

    if (input.category && categoriaPrecificada(input.category)) {
      fonte = 'CATEGORY';
      baseFare = Number(input.category.baseFare) || 0;
      // RN-044 — franquia: os primeiros N km / N min já estão na bandeirada.
      includedDistanceKm = Math.max(0, Number(input.category.includedDistanceKm) || 0);
      includedTimeMinutes = Math.max(0, Number(input.category.includedTimeMinutes) || 0);
      const kmCobrado = Math.max(0, km - includedDistanceKm);
      const minCobrado = Math.max(0, min - includedTimeMinutes);
      distanceCharge = +(kmCobrado * (Number(input.category.pricePerKm) || 0)).toFixed(2);
      timeCharge = +(minCobrado * (Number(input.category.pricePerMinute) || 0)).toFixed(2);
      const bruto = baseFare + distanceCharge + timeCharge;
      const piso = Number(input.category.minimumFare) || 0;
      minimumApplied = bruto < piso;
      tarifaBase = +Math.max(bruto, piso).toFixed(2);
    } else {
      const ruleFare = await this.pricingRulesService.calculateFare(input.tenantId, km, min);
      if (ruleFare != null) {
        fonte = 'PRICING_RULE';
        tarifaBase = ruleFare;
      }
    }

    // RN-044 — multiplicador da cerca da origem (ex.: Área Operacional de alta
    // demanda), configurado pelo Franqueado no painel de cercas. Incide sobre a
    // base; a dinâmica (%) vem depois, sobre a base já multiplicada.
    const cerca = tarifaBase > 0
      ? await this.geofenceRules.multiplicadorTarifa(input.tenantId, categoriaId, input.origem ?? null)
      : { multiplicador: 1, cercaId: null };
    if (cerca.multiplicador !== 1) tarifaBase = +(tarifaBase * cerca.multiplicador).toFixed(2);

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
      breakdown: {
        fonte, baseFare, distanceCharge, timeCharge, minimumApplied,
        includedDistanceKm, includedTimeMinutes,
        multiplicadorCerca: cerca.multiplicador, cercaMultiplicadorId: cerca.cercaId,
      },
    };
  }
}
