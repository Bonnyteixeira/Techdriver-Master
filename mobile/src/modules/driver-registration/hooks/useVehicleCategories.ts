import { useEffect, useState } from 'react';
import { driverRegistrationService } from '../services/driverRegistration.service';
import { VehicleCategoryDto } from '../types/driverRegistration.types';

export function useVehicleCategories(tenantId: string | null) {
  const [categories, setCategories] = useState<VehicleCategoryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenantId) return;
    let active = true;
    setLoading(true);
    setError(null);
    driverRegistrationService.fetchVehicleCategories(tenantId)
      .then((data) => { if (active) setCategories(data); })
      .catch(() => { if (active) setError('Não foi possível carregar as categorias.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tenantId]);

  return { categories, loading, error };
}
