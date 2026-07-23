import { SetMetadata } from '@nestjs/common';

// Chave usada pelo ModuleAccessGuard para checar `Tenant.enabledModules` (wizard de
// franquia, etapa "Módulos & Permissões"). O id passado aqui deve bater com a chave
// usada em MODULOS_PERMISSOES no frontend (ex.: 'motoristas', 'veiculos', 'corridas').
export const REQUIRE_MODULE_KEY = 'requireModule';
export const RequireModule = (moduleId: string) => SetMetadata(REQUIRE_MODULE_KEY, moduleId);
