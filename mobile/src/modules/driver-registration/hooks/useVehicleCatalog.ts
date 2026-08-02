import { useCallback, useEffect, useState } from 'react';
import { DropdownOption } from '@shared/components/Dropdown';
import { vehicleCatalogService } from '../services/vehicleCatalog.service';

// Etapa 03 do wizard — marca/modelo/ano via FIPE, "modelo" dependente da
// "marca" selecionada (e "ano" dependente de marca+modelo).
export function useVehicleCatalog() {
  const [brands, setBrands] = useState<DropdownOption[]>([]);
  const [models, setModels] = useState<DropdownOption[]>([]);
  const [years, setYears] = useState<DropdownOption[]>([]);
  const [brandsLoading, setBrandsLoading] = useState(true);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [yearsLoading, setYearsLoading] = useState(false);

  useEffect(() => {
    let active = true;
    vehicleCatalogService.fetchBrands()
      .then((data) => { if (active) setBrands(data); })
      .catch(() => {})
      .finally(() => { if (active) setBrandsLoading(false); });
    return () => { active = false; };
  }, []);

  const loadModels = useCallback(async (brandCode: string) => {
    setModels([]); setYears([]);
    setModelsLoading(true);
    try {
      setModels(await vehicleCatalogService.fetchModels(brandCode));
    } finally {
      setModelsLoading(false);
    }
  }, []);

  const loadYears = useCallback(async (brandCode: string, modelCode: string) => {
    setYears([]);
    setYearsLoading(true);
    try {
      setYears(await vehicleCatalogService.fetchYears(brandCode, modelCode));
    } finally {
      setYearsLoading(false);
    }
  }, []);

  return { brands, models, years, brandsLoading, modelsLoading, yearsLoading, loadModels, loadYears };
}
