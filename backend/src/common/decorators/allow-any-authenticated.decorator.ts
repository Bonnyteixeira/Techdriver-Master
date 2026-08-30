import { SetMetadata } from '@nestjs/common';

export const ALLOW_ANY_AUTHENTICATED_KEY = 'allowAnyAuthenticated';

/**
 * RBAC Closure Audit (item 4 §10) — marca EXPLICITAMENTE uma rota/controller
 * como "qualquer usuário autenticado pode acessar", quando isso é intencional
 * (self-service, leitura interna compartilhada).
 *
 * Sem esta anotação (nem `@Roles`), o `RolesGuard` deixa passar mas emite um
 * WARN — a decisão de não ter RBAC precisa ser deliberada e visível na revisão,
 * nunca um `@Roles` esquecido silenciosamente (foi o que causou RBAC-02/03).
 */
export const AllowAnyAuthenticated = () => SetMetadata(ALLOW_ANY_AUTHENTICATED_KEY, true);
