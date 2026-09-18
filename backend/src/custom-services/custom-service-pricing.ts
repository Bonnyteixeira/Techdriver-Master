import { CustomService } from './entities/custom-service.entity';

// ─── Gate de Correção (Etapa B) — Achado 2 ─────────────────────────────────
//
// Antes desta função, TODO tipo de precificação de serviço personalizado era
// cobrado como se fosse FIXO — o motor de tarifa (`CategoryPricingEngine`) e
// os DTOs de exibição pro motorista liam `config.precificacao.valor` cru,
// ignorando `config.precificacao.tipo` por completo. Provado ao vivo na
// auditoria adversarial (Etapa A): serviço KM R$2/km numa corrida de 17,8km
// cobrou R$2,00 fixos em vez de R$35,60.
//
// Esta é agora a ÚNICA fórmula de cálculo de serviço personalizado — usada
// tanto pelo motor de tarifa (soma de `totalServicos`) quanto pelo settlement
// real da corrida (split motorista/franquia por serviço, Achado 3).

export interface ServicoPrecificacaoContext {
  /** Tarifa base da corrida ANTES do acréscimo de tarifa dinâmica — decisão de
   * produto: o acréscimo dinâmico não deve inflar o valor do serviço
   * adicional, só a tarifa da corrida em si. */
  tarifaBase: number;
  distanceKm: number;
  timeMin: number;
}

interface FaixaPrecoConfig {
  ateKm?: number;
  valor?: number;
}

interface PrecificacaoConfigShape {
  tipo?: string;
  valor?: number;
  faixas?: FaixaPrecoConfig[];
}

export function calcularValorServicoPersonalizado(
  servico: Pick<CustomService, 'config'>,
  ctx: ServicoPrecificacaoContext,
): number {
  const p = (servico.config?.precificacao ?? {}) as PrecificacaoConfigShape;
  const valor = Number(p.valor) || 0;

  switch (p.tipo) {
    case 'PERCENTUAL':
      return +((Math.max(0, ctx.tarifaBase) * valor) / 100).toFixed(2);

    case 'KM':
      return +(valor * Math.max(0, Number(ctx.distanceKm) || 0)).toFixed(2);

    case 'MINUTO':
      return +(valor * Math.max(0, Number(ctx.timeMin) || 0)).toFixed(2);

    case 'FAIXA': {
      const faixas = Array.isArray(p.faixas)
        ? p.faixas.filter(
            (f): f is { ateKm: number; valor: number } =>
              typeof f?.ateKm === 'number' && typeof f?.valor === 'number',
          )
        : [];
      if (faixas.length === 0) return 0;
      const ordenadas = [...faixas].sort((a, b) => a.ateKm - b.ateKm);
      const distancia = Math.max(0, Number(ctx.distanceKm) || 0);
      // A menor faixa cujo `ateKm` cobre a distância real; se a corrida for
      // mais longa que todas as faixas cadastradas, cobra a última (maior) —
      // nunca deixa a franquia cobrar menos que a faixa mais cara configurada.
      const cobre = ordenadas.find((f) => distancia <= f.ateKm);
      return +(cobre ?? ordenadas[ordenadas.length - 1]).valor.toFixed(2);
    }

    // DINAMICA: limitação conhecida e declarada (não é "resolvido") — não
    // existe hoje um motor real de horário/demanda/região/categoria acoplado
    // a serviços personalizados (isso viveria em `dynamic-fares`, que hoje só
    // se aplica à tarifa da corrida, nunca a um serviço adicional). Aplicar o
    // `valor` base como FIXO é a única leitura honesta possível — nunca
    // finge um cálculo dinâmico que não existe.
    case 'DINAMICA':
    case 'FIXO':
    default:
      return +valor.toFixed(2);
  }
}
