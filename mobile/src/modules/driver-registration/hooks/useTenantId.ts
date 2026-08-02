import { useEffect, useState } from 'react';
import { useAppStore } from '@store/app.store';
import { driverRegistrationService } from '../services/driverRegistration.service';

export interface UseTenantIdResult {
  tenantId: string | null;
  loading: boolean;
  error: string | null;
}

// Lê o tenantId já resolvido pela tela de Localização do onboarding
// (GET /public/franchise-locations, ver CountryScreen.tsx) — normalmente já
// está no app.store quando o motorista chega aqui. O fallback
// GET /tenants/public/default só entra em jogo em caminhos que pulam o
// onboarding (ex.: bypass de dev direto pro DriverNavigator).
//
// Antes, uma falha aqui (backend fora do ar, EXPO_PUBLIC_API_URL errada) era
// engolida em silêncio — tenantId ficava null pra sempre e todo hook
// dependente (useVehicleCategories, useRequiredDocuments, etc.) ficava preso
// em loading=true indefinidamente, sem nenhuma mensagem pro usuário. Agora
// expõe loading/error explícitos pra tela poder mostrar o motivo real.
export function useTenantId(): UseTenantIdResult {
  const tenantId = useAppStore((s) => s.tenantId);
  const setTenantId = useAppStore((s) => s.setTenantId);
  const [loading, setLoading] = useState(!tenantId);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (tenantId) { setLoading(false); return; }
    let active = true;
    setLoading(true);
    setError(null);
    driverRegistrationService.fetchDefaultTenant()
      .then((tenant) => { if (active) setTenantId(tenant.id); })
      .catch(() => { if (active) setError('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tenantId, setTenantId]);

  return { tenantId, loading, error };
}
