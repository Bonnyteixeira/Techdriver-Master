import { useEffect, useState } from 'react';
import { useAppStore } from '@store/app.store';
import { passengerRegistrationService } from '../services/passengerRegistration.service';

export interface UseTenantIdResult {
  tenantId: string | null;
  enabledPaymentMethods: string[] | null;
  loading: boolean;
  error: string | null;
}

// Mesmo raciocínio de driver-registration/hooks/useTenantId.ts — lê o
// tenantId já resolvido pela tela de Localização do onboarding; o fallback
// GET /tenants/public/default só entra em jogo em caminhos que pulam o
// onboarding. loading/error explícitos em vez de engolir falha em silêncio.
export function useTenantId(): UseTenantIdResult {
  const tenantId = useAppStore((s) => s.tenantId);
  const setTenantId = useAppStore((s) => s.setTenantId);
  const [enabledPaymentMethods, setEnabledPaymentMethods] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    passengerRegistrationService.fetchDefaultTenant(tenantId ?? undefined)
      .then((tenant) => {
        if (!active) return;
        if (!tenantId) setTenantId(tenant.id);
        setEnabledPaymentMethods(tenant.enabledPaymentMethods);
      })
      .catch(() => { if (active) setError('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);

  return { tenantId, enabledPaymentMethods, loading, error };
}
