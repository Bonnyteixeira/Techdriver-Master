import { useEffect, useState } from 'react';
import { driverRegistrationService } from '../services/driverRegistration.service';
import { DriverContractDto } from '../types/driverRegistration.types';

export function useDriverContract(tenantId: string | null) {
  const [contract, setContract] = useState<DriverContractDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenantId) return;
    let active = true;
    setLoading(true);
    setError(null);
    driverRegistrationService.fetchContract(tenantId)
      .then((data) => { if (active) setContract(data); })
      .catch(() => { if (active) setError('Não foi possível carregar o contrato.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tenantId]);

  return { contract, loading, error };
}
