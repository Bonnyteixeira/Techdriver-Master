import { CustomService } from './entities/custom-service.entity';

// ─── CAT-01 — separação de domínios de "categoria" ──────────────────────────
//
// A plataforma tem DOIS conceitos distintos que já foram confundidos no
// código (ver auditoria do módulo Categorias):
//
//   • ServiceCategory  (tabela service_categories)  — categoria de CORRIDA
//     (Econômico / Executivo / Moto), com precificação. É o que o passageiro
//     escolhe ao pedir uma corrida.
//
//   • CustomServiceCategory (tabela custom_service_categories) — apenas
//     AGRUPAMENTO VISUAL dos serviços personalizados no Painel Master
//     ("Conforto", "Premium"). NUNCA entra em nenhuma regra de corrida.
//
// `CustomService.categoriaId` é o agrupamento visual e SÓ ISSO. A
// compatibilidade real entre um serviço personalizado e uma categoria de
// corrida vive em `config.compatibilidade.categoriasPermitidas` — um array
// de `ServiceCategory.id`. Vazio/ausente = compatível com todas as categorias.

interface CompatibilidadeConfig {
  categoriasPermitidas?: unknown;
}

/**
 * Ids de ServiceCategory com os quais o serviço é compatível.
 * Lista vazia = sem restrição (vale pra qualquer categoria).
 */
export function getCategoriasPermitidas(service: Pick<CustomService, 'config'>): string[] {
  const compat = (service.config as { compatibilidade?: CompatibilidadeConfig } | undefined)?.compatibilidade;
  const lista = compat?.categoriasPermitidas;
  if (!Array.isArray(lista)) return [];
  return lista.filter((x): x is string => typeof x === 'string' && x.length > 0);
}

/**
 * Um serviço personalizado é aplicável a uma corrida daquela categoria?
 *
 * - sem `categoriasPermitidas` configuradas → sempre `true`
 * - com lista configurada → só se o id da categoria da corrida estiver nela
 * - com lista configurada mas corrida SEM categoria → `false`
 *   (o serviço foi explicitamente restrito; não dá pra afirmar compatibilidade)
 */
export function isCustomServiceCompativelComCategoria(
  service: Pick<CustomService, 'config'>,
  serviceCategoryId: string | null | undefined,
): boolean {
  const permitidas = getCategoriasPermitidas(service);
  if (permitidas.length === 0) return true;
  if (!serviceCategoryId) return false;
  return permitidas.includes(serviceCategoryId);
}
