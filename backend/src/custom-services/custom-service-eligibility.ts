import { CustomService } from './entities/custom-service.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Veiculo, VeiculoCategoria } from '../veiculos/entities/veiculo.entity';

// ─── Gate Final (Achado C) — "Elegibilidade" ───────────────────────────────
//
// A tela promete, textualmente: "O despacho considerará elegível apenas o
// motorista/veículo que atender a TODOS os critérios abaixo" para 6
// critérios em `config.compatibilidade`. Até o Gate Final nenhum dos 6 era
// lido pelo motor de despacho real (`DispatchService.resolve()`) — provado
// ao vivo na auditoria adversarial. Este módulo é o motor de fato,
// consumido por `DispatchService` logo depois de `matchDriverServices()`
// (que já filtra por "o motorista se cadastrou pra oferecer este serviço",
// um conceito diferente e complementar: aqui é "mesmo cadastrado, ele
// PREENCHE os critérios que a franquia configurou pra este serviço").
//
// Missão Enterprise Gold — cobertura ampliada pra 6/6 critérios reais:
//   • avaliacaoMinima         → REAL, `Motorista.rating`.
//   • tempoPlataformaMeses    → REAL, meses desde `Motorista.createdAt`.
//   • documentacaoObrigatoria → REAL, reaproveita o cálculo de documento
//                                vencido do próprio `resolveSemMetricas`.
//   • veiculosPermitidos/
//     veiculosBloqueados       → REAL, via `Veiculo.carroceria` (nova coluna,
//                                mesma taxonomia da tela: SEDAN/SUV/MINIVAN/
//                                UTILITARIO/MOTO/COMPACTO — migration
//                                1700000158000). Quando `carroceria` não foi
//                                informada (veículo cadastrado antes desta
//                                migration), cai pro mapeamento parcial
//                                anterior via `Veiculo.categoria` (faixa
//                                comercial: só SUV/MOTO/MINIVAN têm
//                                equivalente direto) — nunca bloqueia por um
//                                tipo que nenhuma das duas fontes consegue
//                                verificar.
//   • aceitaPet               → REAL, `Motorista.aceitaPet` (nova coluna,
//                                default true — zero regressão). Continua
//                                coexistindo com `matchDriverServices()`/
//                                `DriverServiceOption` (o motorista só é
//                                convocado se cadastrou o serviço) — agora
//                                as duas camadas se somam: cadastrado E com
//                                a preferência ligada.

const TIPO_VEICULO_PARA_CATEGORIA: Partial<Record<string, VeiculoCategoria>> = {
  SUV: VeiculoCategoria.SUV,
  MOTO: VeiculoCategoria.MOTO,
  MINIVAN: VeiculoCategoria.VAN,
};

type Carroceria = 'SEDAN' | 'SUV' | 'MINIVAN' | 'UTILITARIO' | 'MOTO' | 'COMPACTO';

interface CompatibilidadeConfig {
  aceitaPet?: unknown;
  avaliacaoMinima?: unknown;
  tempoPlataformaMeses?: unknown;
  documentacaoObrigatoria?: unknown;
  veiculosPermitidos?: unknown;
  veiculosBloqueados?: unknown;
}

interface RegrasConfig {
  bloquearDespachoIncompativel?: unknown;
}

function getCompatibilidade(service: Pick<CustomService, 'config'>): CompatibilidadeConfig {
  return (service.config as { compatibilidade?: CompatibilidadeConfig } | undefined)?.compatibilidade ?? {};
}

/** Regras Operacionais → "Bloquear Despacho Incompatível" (Achado C2) — só
 * quando este toggle NÃO está explicitamente desligado pra este serviço a
 * elegibilidade é aplicada como filtro real (hard block); default `true`
 * (mesmo default de `regrasPadrao()` no frontend). */
export function servicoBloqueiaDespachoIncompativel(service: Pick<CustomService, 'config'>): boolean {
  const regras = (service.config as { regras?: RegrasConfig } | undefined)?.regras ?? {};
  return regras.bloquearDespachoIncompativel !== false;
}

function mesesDesde(data: Date, agora: Date): number {
  const anos = agora.getFullYear() - data.getFullYear();
  const meses = agora.getMonth() - data.getMonth();
  let total = anos * 12 + meses;
  if (agora.getDate() < data.getDate()) total -= 1;
  return Math.max(0, total);
}

/** Confere se a carroceria real do veículo está numa lista de tipos da tela.
 * Prioriza `carroceria` (taxonomia idêntica, 6/6 tipos verificáveis); só cai
 * pro mapeamento parcial por `categoria` comercial quando `carroceria` não
 * foi informada (veículo pré-migration). */
function carroceriaNaLista(veiculo: { carroceria?: Carroceria | null; categoria?: VeiculoCategoria } | null, tipos: string[]): boolean | null {
  if (veiculo?.carroceria) return tipos.includes(veiculo.carroceria);
  const mapeados = tipos.map((t) => TIPO_VEICULO_PARA_CATEGORIA[t]).filter((t): t is VeiculoCategoria => !!t);
  if (mapeados.length === 0) return null; // nada verificável por nenhuma das 2 fontes
  if (!veiculo?.categoria) return null;
  return mapeados.includes(veiculo.categoria);
}

function veiculoTipoPermitido(veiculo: { carroceria?: Carroceria | null; categoria?: VeiculoCategoria } | null, tipos: string[]): boolean {
  // Sem veículo ativo nenhum — uma lista de permitidos exige um tipo
  // específico que não há como o motorista satisfazer (diferente de "tem
  // veículo mas o tipo não está verificável", que não bloqueia).
  if (!veiculo) return false;
  const resultado = carroceriaNaLista(veiculo, tipos);
  if (resultado === null) return true; // não verificável — nunca bloqueia
  return resultado;
}

function veiculoTipoBloqueado(veiculo: { carroceria?: Carroceria | null; categoria?: VeiculoCategoria } | null, tipos: string[]): boolean {
  if (!veiculo) return false; // nada a bloquear sem veículo ativo
  const resultado = carroceriaNaLista(veiculo, tipos);
  if (resultado === null) return false; // não verificável — nunca bloqueia
  return resultado;
}

/**
 * O motorista atende aos critérios de elegibilidade REAIS deste serviço?
 * `comDocumentoVencido`: pré-calculado pelo chamador (mesma query já feita
 * por `resolveSemMetricas` pra exceção operacional geral — nunca duplicado).
 */
export function motoristaAtendeElegibilidade(
  service: Pick<CustomService, 'config'>,
  motorista: Pick<Motorista, 'rating' | 'createdAt' | 'aceitaPet'>,
  veiculo: Partial<Pick<Veiculo, 'categoria' | 'carroceria'>> | null,
  comDocumentoVencido: boolean,
  agora: Date = new Date(),
): boolean {
  const c = getCompatibilidade(service);

  if (c.aceitaPet === true && motorista.aceitaPet === false) return false;

  const avaliacaoMinima = Number(c.avaliacaoMinima) || 0;
  if (avaliacaoMinima > 0 && Number(motorista.rating ?? 0) < avaliacaoMinima) return false;

  const tempoPlataformaMeses = Number(c.tempoPlataformaMeses) || 0;
  if (tempoPlataformaMeses > 0 && mesesDesde(motorista.createdAt, agora) < tempoPlataformaMeses) return false;

  if (c.documentacaoObrigatoria === true && comDocumentoVencido) return false;

  const veiculosPermitidos = Array.isArray(c.veiculosPermitidos) ? c.veiculosPermitidos.filter((x): x is string => typeof x === 'string') : [];
  if (veiculosPermitidos.length > 0 && !veiculoTipoPermitido(veiculo, veiculosPermitidos)) return false;

  const veiculosBloqueados = Array.isArray(c.veiculosBloqueados) ? c.veiculosBloqueados.filter((x): x is string => typeof x === 'string') : [];
  if (veiculosBloqueados.length > 0 && veiculoTipoBloqueado(veiculo, veiculosBloqueados)) return false;

  return true;
}
