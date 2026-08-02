import { useEffect, useState } from 'react';
import { onboardingService } from '../onboarding.service';
import { FranchiseLocation } from '../onboarding.types';

export interface UseFranchiseLocationsResult {
  locations: FranchiseLocation[];
  loading: boolean;
  error: string | null;
}

// Busca uma vez, na montagem da tela de Localização — mesmo padrão dos hooks
// do wizard de motorista (useVehicleCategories etc.): sem cache entre
// sessões, sem fallback fixo. Se a chamada falhar, expõe o erro em vez de
// deixar a tela presa num loading infinito ou com listas vazias sem motivo.
export function useFranchiseLocations(): UseFranchiseLocationsResult {
  const [locations, setLocations] = useState<FranchiseLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    onboardingService.getFranchiseLocations()
      .then((data) => { if (active) setLocations(data); })
      .catch(() => { if (active) setError('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return { locations, loading, error };
}
