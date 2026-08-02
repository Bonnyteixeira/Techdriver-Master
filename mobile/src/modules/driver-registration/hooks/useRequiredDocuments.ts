import { useEffect, useState } from 'react';
import { driverRegistrationService } from '../services/driverRegistration.service';
import { DriverDocumentTypeDto } from '../types/driverRegistration.types';

export function useRequiredDocuments(tenantId: string | null) {
  const [types, setTypes] = useState<DriverDocumentTypeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenantId) return;
    let active = true;
    setLoading(true);
    setError(null);
    driverRegistrationService.fetchDocumentTypes(tenantId)
      .then((data) => { if (active) setTypes(data); })
      .catch(() => { if (active) setError('Não foi possível carregar os documentos exigidos.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tenantId]);

  return { types, loading, error };
}
