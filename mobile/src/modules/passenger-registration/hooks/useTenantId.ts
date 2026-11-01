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
// tenantId já resolvido pela tela de Localização do onboarding.
// F0-06 — sem fallback para "o 1º tenant ATIVO": sem cidade escolhida a
// tela mostra o erro; com cidade, só lê os métodos de pagamento DELA.
export function useTenantId(): UseTenantIdResult {
  const tenantId = useAppStore((s) => s.tenantId);
  const [enabledPaymentMethods, setEnabledPaymentMethods] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(!!tenantId);
  const [error, setError] = useState<string | null>(tenantId ? null : 'Escolha sua cidade antes de continuar o cadastro.');

  useEffect(() => {
    if (!tenantId) {
      setLoading(false);
      setError('Escolha sua cidade antes de continuar o cadastro.');
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    passengerRegistrationService.fetchDefaultTenant(tenantId)
      .then((tenant) => { if (active) setEnabledPaymentMethods(tenant.enabledPaymentMethods); })
      .catch((err: any) => {
        if (!active) return;
        setError(err?.response?.status === 404
          ? 'Esta cidade não está disponível para cadastro no momento. Escolha outra cidade.'
          : 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tenantId]);

  return { tenantId, enabledPaymentMethods, loading, error };
}
