import { Role } from '../roles/roles.enum';
import { CancelamentoMotivo, CorridaStatus } from './entities/corrida.entity';

// ─────────────────────────────────────────────────────────────────────────────
//  Etapa 5 — regras puras do cancelamento (RN-056).
//  Sem I/O: o CorridasService lê corrida/categoria/configuração e decide aqui,
//  e os testes cobrem cada regra sem montar o service.
// ─────────────────────────────────────────────────────────────────────────────

const ADMIN_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];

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
  if (role === Role.PASSENGER && status && [CorridaStatus.SOLICITADA, CorridaStatus.BUSCANDO_MOTORISTA].includes(status)) {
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
