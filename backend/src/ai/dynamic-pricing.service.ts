import { Injectable } from '@nestjs/common';

export interface DemandContext {
  tenantId:             string;
  cityId?:              string;
  demandCount:          number;  // corridas solicitadas nos últimos 15 min
  supplyCount:          number;  // motoristas online disponíveis
  maxMultiplier?:       number;  // teto do multiplicador (padrão 2.5)
  activationThreshold?: number;  // multiplicador mínimo para ativar surge (padrão 1.1)
}

export interface PricingMultiplier {
  tenantId:    string;
  cityId:      string | null;
  multiplier:  number;      // 1.0 = normal; > 1.0 = surge
  surgeActive: boolean;
  demandCount: number;
  supplyCount: number;
  reason:      string;
}

const DEFAULT_MAX_MULTIPLIER        = 2.5;
const DEFAULT_ACTIVATION_THRESHOLD  = 1.1;

@Injectable()
export class DynamicPricingService {
  /**
   * Calcula o multiplicador de surto baseado na relação oferta/demanda.
   * doc/14 §Precificação Inteligente — variáveis: demanda e oferta.
   * RN-IA-003: isolado por tenantId/cityId.
   */
  calculateMultiplier(ctx: DemandContext): PricingMultiplier {
    const max       = ctx.maxMultiplier       ?? DEFAULT_MAX_MULTIPLIER;
    const threshold = ctx.activationThreshold ?? DEFAULT_ACTIVATION_THRESHOLD;

    const supply = Math.max(ctx.supplyCount, 1);
    const raw    = ctx.demandCount / supply;
    const capped = +Math.min(Math.max(raw, 1.0), max).toFixed(2);

    const surgeActive = capped >= threshold;

    let reason: string;
    if (ctx.supplyCount === 0) {
      reason = 'SEM_MOTORISTAS_DISPONIVEIS';
    } else if (surgeActive) {
      reason = `ALTA_DEMANDA_${ctx.demandCount}_REQ_${ctx.supplyCount}_DISP`;
    } else {
      reason = 'DEMANDA_NORMAL';
    }

    return {
      tenantId:    ctx.tenantId,
      cityId:      ctx.cityId ?? null,
      multiplier:  capped,
      surgeActive,
      demandCount: ctx.demandCount,
      supplyCount: ctx.supplyCount,
      reason,
    };
  }
}
