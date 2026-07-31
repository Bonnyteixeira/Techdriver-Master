// Token isolado do módulo/controller de propósito — health.module.ts e
// health.controller.ts importando um do outro (módulo precisa do token pra
// registrar o provider, controller precisa do token pra @Inject) causava
// import circular: a classe HealthController é decorada durante a avaliação
// do módulo do controller, momento em que o require circular de volta pro
// health.module.ts ainda não tinha terminado de exportar a constante —
// @Inject(HEALTH_REDIS_CLIENT) recebia `undefined` em runtime (só em prod/
// dist compilado; ts-node em watch mode mascarava o problema). Erro real:
// "Nest can't resolve dependencies of the HealthController (DataSource, ?)".
export const HEALTH_REDIS_CLIENT = 'HEALTH_REDIS_CLIENT';
