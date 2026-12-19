import { useAppStore } from '@store/app.store';
import { useDriverRegistrationStore } from '../driverRegistration.store';

export interface UseTenantIdResult {
  tenantId: string | null;
  loading: boolean;
  error: string | null;
}

export const SEM_CIDADE_MSG = 'Escolha sua cidade antes de continuar o cadastro.';

// Lê o tenantId resolvido pela tela de Localização do onboarding
// (GET /public/franchise-locations, ver CountryScreen.tsx).
//
// F0-06 — não existe mais fallback para "o tenant ATIVO mais antigo"
// (GET /tenants/public/default sem tenantId): ele podia ser a Holding e
// cadastrar o motorista numa operação que não é a cidade dele. Sem cidade
// escolhida, a tela mostra o erro e o usuário volta para a Localização.
export function resolverTenantCadastro(tenantId: string | null): UseTenantIdResult {
  return { tenantId, loading: false, error: tenantId ? null : SEM_CIDADE_MSG };
}

export function useTenantId(): UseTenantIdResult {
  const tenantLocalizacao = useAppStore((s) => s.tenantId);
  // "Completar cadastro": a operação é a do próprio motorista (definida pela
  // franquia no painel), nunca a cidade escolhida na tela de Localização.
  const tenantCompletar = useDriverRegistrationStore((s) => s.completar?.tenantId ?? null);
  return resolverTenantCadastro(tenantCompletar ?? tenantLocalizacao);
}
