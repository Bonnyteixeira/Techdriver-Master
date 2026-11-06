import { Role } from '../roles/roles.enum';
import { CancelamentoMotivo, CorridaStatus } from './entities/corrida.entity';
import { haversineKm } from '../common/utils/haversine.util';

// ─────────────────────────────────────────────────────────────────────────────
//  Etapa 5 — regras puras do cancelamento, do no-show e da espera (RN-055..058).
//  Sem I/O: o CorridasService lê corrida/categoria/configuração e decide aqui,
//  e os testes cobrem cada regra sem montar o service.
// ─────────────────────────────────────────────────────────────────────────────

const ADMIN_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];

// Estados em que ainda não há motorista designado (AGUARDANDO_PAGAMENTO veio
// da Etapa 2: cartão recusado / Pix pendente antes do despacho).
export const STATUS_SEM_MOTORISTA = [
  CorridaStatus.SOLICITADA, CorridaStatus.AGUARDANDO_PAGAMENTO, CorridaStatus.BUSCANDO_MOTORISTA,
];

// RN-056 — motivo validado por papel. Antes o motivo vinha do cliente sem
// checagem (`ctl:72-75`): um passageiro mandava MOTORISTA_CANCELOU e escapava
// da taxa; um motorista mandava PASSAGEIRO_AUSENTE em qualquer status.
// Motivos de sistema (TEMPO_ESGOTADO, MOTORISTA_NAO_ENCONTRADO,
// FRANQUIA_SUSPENSA, REJEITADA_OPERACIONALMENTE) só nascem no servidor, sem
// requester.
const MOTIVOS_POR_PAPEL: Partial<Record<Role, CancelamentoMotivo[]>> = {
  [Role.PASSENGER]: [CancelamentoMotivo.PASSAGEIRO_CANCELOU],
  [Role.DRIVER]: [CancelamentoMotivo.MOTORISTA_CANCELOU, CancelamentoMotivo.PASSAGEIRO_AUSENTE],
};
const MOTIVOS_ADMIN = [
  CancelamentoMotivo.PASSAGEIRO_CANCELOU, CancelamentoMotivo.MOTORISTA_CANCELOU,
  CancelamentoMotivo.PROBLEMA_TECNICO, CancelamentoMotivo.PASSAGEIRO_AUSENTE,
];

export function motivosPermitidos(role: Role, status?: CorridaStatus): CancelamentoMotivo[] {
  if (ADMIN_ROLES.includes(role)) return MOTIVOS_ADMIN;
  const base = MOTIVOS_POR_PAPEL[role] ?? [];
  // O app do passageiro cancela a corrida ainda sem motorista quando o Pix
  // expira na tela (ConfirmPaymentScreen) — sem motorista não há taxa, então
  // o motivo não abre brecha.
  if (role === Role.PASSENGER && status && STATUS_SEM_MOTORISTA.includes(status)) {
    return [...base, CancelamentoMotivo.TEMPO_ESGOTADO];
  }
  return base;
}

// RN-056 / EST-04 — motorista que desiste antes do embarque devolve a corrida
// à busca (o passageiro continua precisando da viagem), em vez de cancelá-la.
export const STATUS_REDESPACHO = [
  CorridaStatus.MOTORISTA_ACEITO, CorridaStatus.MOTORISTA_A_CAMINHO, CorridaStatus.MOTORISTA_CHEGOU,
];

export function deveRedespachar(motivo: CancelamentoMotivo, status: CorridaStatus): boolean {
  return motivo === CancelamentoMotivo.MOTORISTA_CANCELOU && STATUS_REDESPACHO.includes(status);
}

const arred = (v: number) => Math.round(v * 100) / 100;

export interface TaxaCancelamento {
  cobravel: boolean;
  valor: number;
  /** Fim da janela gratuita (ISO) quando ainda há motorista a caminho. */
  gratisAte: string | null;
  motivo: string;
}

// RN-055 — taxa de cancelamento do passageiro por categoria. Grátis antes de
// haver motorista e dentro de `freeCancellationMinutes` contados do aceite;
// depois disso (ou com o motorista já no local) cobra `cancellationFee`.
export function calcularTaxaCancelamento(p: {
  status: CorridaStatus;
  aceitoAt: Date | null;
  agora: Date;
  cancellationFee: number | null | undefined;
  freeCancellationMinutes: number | null | undefined;
}): TaxaCancelamento {
  const valor = arred(Math.max(0, Number(p.cancellationFee) || 0));
  const gratis = (motivo: string, gratisAte: string | null = null): TaxaCancelamento => ({ cobravel: false, valor: 0, gratisAte, motivo });
  if (STATUS_SEM_MOTORISTA.includes(p.status)) return gratis('Ainda sem motorista designado');
  if (!STATUS_REDESPACHO.includes(p.status)) return gratis('Corrida não pode ser cancelada no status atual');
  if (valor <= 0) return gratis('Categoria sem taxa de cancelamento');
  if (p.status === CorridaStatus.MOTORISTA_CHEGOU) return { cobravel: true, valor, gratisAte: null, motivo: 'Motorista já está no local de embarque' };
  const minutosGratis = Math.max(0, Number(p.freeCancellationMinutes) || 0);
  const inicio = p.aceitoAt ?? p.agora;
  const fim = new Date(inicio.getTime() + minutosGratis * 60_000);
  if (p.agora < fim) return gratis('Dentro do tempo de cancelamento gratuito', fim.toISOString());
  return { cobravel: true, valor, gratisAte: fim.toISOString(), motivo: 'Fora do tempo de cancelamento gratuito' };
}

// RN-057/058 — tolerância de espera: a da categoria quando configurada, senão
// o "tempo de espera gratuito" do tenant (Painel > Corridas > Configurações) —
// a mesma que o app do motorista mostra no contador.
export function toleranciaEsperaMin(toleranciaCategoria: number | null | undefined, padraoTenant: number): number {
  const cat = Number(toleranciaCategoria);
  return Number.isFinite(cat) && cat > 0 ? cat : padraoTenant;
}

// RN-057 — no-show só depois da tolerância, com a espera aberta no servidor.
export function noShowLiberadoEm(waitingStartedAt: Date | null, toleranciaMin: number): Date | null {
  if (!waitingStartedAt) return null;
  return new Date(waitingStartedAt.getTime() + toleranciaMin * 60_000);
}

// RN-058 — taxa de espera: minutos inteiros além da tolerância × valor/min da
// categoria, limitados a `maxWaitMinutes` (0 = sem limite).
export function calcularTaxaEspera(p: {
  waitingStartedAt: Date | null;
  embarqueAt: Date;
  toleranciaMin: number;
  valorPorMinuto: number | null | undefined;
  maxMinutos: number | null | undefined;
}): { minutosCobrados: number; valor: number } {
  const porMin = Math.max(0, Number(p.valorPorMinuto) || 0);
  if (!p.waitingStartedAt || porMin <= 0) return { minutosCobrados: 0, valor: 0 };
  const esperados = Math.floor((p.embarqueAt.getTime() - p.waitingStartedAt.getTime()) / 60_000);
  let minutos = Math.max(0, esperados - p.toleranciaMin);
  const max = Math.max(0, Number(p.maxMinutos) || 0);
  if (max > 0) minutos = Math.min(minutos, max);
  return { minutosCobrados: minutos, valor: arred(minutos * porMin) };
}

// RN-059 — "Cheguei" só perto do embarque. Vale a zona de chegada já marcada
// pelo rastreamento do servidor (arrival_zone_entered_at, 100 m, pelos pings
// do GPS) ou a posição enviada no próprio "Cheguei" a até RAIO_CHEGADA_KM da
// origem (margem para o erro do GPS). O "Iniciar" exige MOTORISTA_CHEGOU, então
// herda a mesma prova de proximidade. Sem coordenadas de origem não há como
// medir — não bloqueia.
export const RAIO_CHEGADA_KM = 0.2;

export function chegadaNoEmbarque(p: {
  origemLat: unknown; origemLng: unknown;
  lat?: number | null; lng?: number | null;
  arrivalZoneEnteredAt?: Date | null;
}): { permitido: boolean; distanciaKm: number | null } {
  if (p.arrivalZoneEnteredAt) return { permitido: true, distanciaKm: null };
  const oLat = Number(p.origemLat); const oLng = Number(p.origemLng);
  if (!Number.isFinite(oLat) || !Number.isFinite(oLng) || (p.origemLat == null || p.origemLng == null)) return { permitido: true, distanciaKm: null };
  if (p.lat == null || p.lng == null || !Number.isFinite(Number(p.lat)) || !Number.isFinite(Number(p.lng))) {
    return { permitido: false, distanciaKm: null };
  }
  const d = haversineKm(oLat, oLng, Number(p.lat), Number(p.lng));
  return { permitido: d <= RAIO_CHEGADA_KM, distanciaKm: Math.round(d * 1000) / 1000 };
}
