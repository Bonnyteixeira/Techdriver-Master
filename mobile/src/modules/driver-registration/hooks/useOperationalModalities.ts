import { useEffect, useState } from 'react';
import { driverRegistrationService } from '../services/driverRegistration.service';
import { BillingModalitiesDto } from '../types/driverRegistration.types';

export function useOperationalModalities(tenantId: string | null) {
  const [data, setData] = useState<BillingModalitiesDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenantId) return;
    let active = true;
    setLoading(true);
    setError(null);
    driverRegistrationService.fetchBillingModalities(tenantId)
      .then((res) => { if (active) setData(res); })
      .catch(() => { if (active) setError('Não foi possível carregar as modalidades operacionais.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tenantId]);

  return { data, loading, error };
}
