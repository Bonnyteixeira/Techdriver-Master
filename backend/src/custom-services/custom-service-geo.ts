import { CustomService } from './entities/custom-service.entity';

// ─── Gate Final (Achado C3) — Disponibilidade Geográfica (`config.areas`) ──
//
// A tela promete "Defina onde o serviço está disponível — por estado,
// cidade ou bairro" e, com a lista vazia, "o serviço fica disponível em
// toda a área de atuação da franquia" (texto literal da UI — ver
// `disponibilidade-geografica/index.tsx`). Até o Gate Final, `config.areas`
// era gravado e nunca lido em lugar nenhum.
//
// Limitação estrutural, declarada e não escondida: nem `Corrida` nem
// `Tenant` guardam bairro — só `Tenant.city`/`Tenant.state` (cada franquia
// já opera numa única cidade/estado, por desenho de produto — ver
// `doc/ROADMAP.md`/checklist de homologação). Entradas de nível `BAIRRO`
// não têm contra o que comparar hoje e são ignoradas (nunca combinam,
// nunca decidem o resultado) — o mesmo tratamento "honesto" já usado pela
// limitação de DINAMICA no motor de precificação.
interface AreaGeografica {
  nivel?: unknown;
  nome?: unknown;
  disponivel?: unknown;
}

interface DisponibilidadeConfig {
  areas?: unknown;
}

function normaliza(v: string): string {
  return v.trim().toLocaleLowerCase('pt-BR');
}

export function getAreasConfiguradas(service: Pick<CustomService, 'config'>): AreaGeografica[] {
  const areas = (service.config as DisponibilidadeConfig | undefined)?.areas;
  if (!Array.isArray(areas)) return [];
  return areas.filter((a): a is AreaGeografica => !!a && typeof a === 'object');
}

/**
 * Um serviço personalizado está disponível na área (cidade/estado) do
 * tenant que o vende?
 *
 * - sem `areas` configuradas → sempre disponível (mesmo texto da UI)
 * - com `areas` configuradas → funciona como lista de COBERTURA: só fica
 *   disponível se existir uma entrada CIDADE ou ESTADO que combine com a
 *   cidade/estado do tenant E esteja marcada `disponivel:true`. A entrada
 *   mais específica (CIDADE) tem precedência sobre a menos específica
 *   (ESTADO) quando as duas existirem pro mesmo tenant.
 */
export function isCustomServiceDisponivelNaArea(
  service: Pick<CustomService, 'config'>,
  tenant: { cidade?: string | null; estado?: string | null },
): boolean {
  const areas = getAreasConfiguradas(service);
  if (areas.length === 0) return true;

  const cidadeTenant = tenant.cidade ? normaliza(tenant.cidade) : null;
  const estadoTenant = tenant.estado ? normaliza(tenant.estado) : null;

  const matchCidade = cidadeTenant
    ? areas.find((a) => a.nivel === 'CIDADE' && typeof a.nome === 'string' && normaliza(a.nome) === cidadeTenant)
    : undefined;
  if (matchCidade) return matchCidade.disponivel !== false;

  const matchEstado = estadoTenant
    ? areas.find((a) => a.nivel === 'ESTADO' && typeof a.nome === 'string' && normaliza(a.nome) === estadoTenant)
    : undefined;
  if (matchEstado) return matchEstado.disponivel !== false;

  // Áreas configuradas mas nenhuma bate com a localização do tenant (ou é
  // nível BAIRRO, não verificável): a lista funciona como cobertura restrita
  // — fora dela, indisponível.
  return false;
}
