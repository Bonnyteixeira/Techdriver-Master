import { SetMetadata } from '@nestjs/common';

// Chave usada pelo ModuleAccessGuard para checar `Tenant.enabledModules` (wizard de
// franquia, etapa "Módulos & Permissões"). O(s) id(s) passado(s) aqui deve(m) bater com
// a chave usada em MODULOS_PERMISSOES no frontend (ex.: 'motoristas', 'veiculos', 'corridas').
// Aceita múltiplos ids (OR — passa se QUALQUER um estiver habilitado) para os poucos
// endpoints que são compartilhados por dois módulos wizard-toggleable diferentes
// (ex.: GET /geofences serve tanto 'cercas-geograficas' quanto 'central-inteligencia-urbana').
export const REQUIRE_MODULE_KEY = 'requireModule';
export const RequireModule = (...moduleIds: string[]) => SetMetadata(REQUIRE_MODULE_KEY, moduleIds);
