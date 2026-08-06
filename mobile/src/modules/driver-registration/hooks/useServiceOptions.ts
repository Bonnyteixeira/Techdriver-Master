import { useEffect, useState } from 'react';
import { driverRegistrationService } from '../services/driverRegistration.service';
import { ServiceOptionDto } from '../types/driverRegistration.types';

export function useServiceOptions(tenantId: string | null) {
  const [options, setOptions] = useState<ServiceOptionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenantId) return;
    let active = true;
    setLoading(true);
    setError(null);
    driverRegistrationService.fetchServiceOptions(tenantId)
      .then((data) => { if (active) setOptions(data); })
      .catch(() => { if (active) setError('Não foi possível carregar os serviços disponíveis.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tenantId]);

  return { options, loading, error };
}
