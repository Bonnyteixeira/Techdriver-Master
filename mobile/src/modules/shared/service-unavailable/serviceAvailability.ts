import { Routes } from '@navigation/routes';

// RN-036 / TELA-09 — o backend responde 409 TENANT_NOT_PRODUCTION_READY no
// cadastro, no login e na criação de corrida quando a operação da cidade
// ainda não está pronta. Antes o app mostrava a mensagem crua.
export function isTenantIndisponivel(err: any): boolean {
  return err?.response?.status === 409 && err?.response?.data?.code === 'TENANT_NOT_PRODUCTION_READY';
}

export function rotaServicoIndisponivel(err: any): { name: string; params: { message: string } } {
  return {
    name: Routes.SERVICE_UNAVAILABLE,
    params: { message: err?.response?.data?.message ?? 'Este serviço ainda não está disponível nesta cidade.' },
  };
}
