import { TenantPaymentProvider } from '../entities/tenant-payment-provider.entity';

// Certificação de produção (Financeiro — 2ª passada): credenciais reais de
// gateway (secretKey/accessToken/webhookSecret/certificado/chavePix) nunca
// podem chegar ao cliente HTTP em texto puro — são decriptografadas
// automaticamente pelo encryptedColumn transformer assim que o Repository lê
// a linha. Extraído como função pura reaproveitada por TODO ponto que devolve
// um TenantPaymentProvider numa resposta HTTP: a tela "Gateways"
// (TenantPaymentProvidersService) e o wizard de onboarding de franquia
// (MasterService.onboardFranchise — achado irmão: o mesmo endpoint que
// zelosamente tira `adminPassword` da resposta ainda devolvia os 5 campos de
// gateway em texto puro). Mantém o sinal "configurado ou não" (placeholder
// mascarado vs. null) pra UI, nunca o valor real.
export function sanitizeProviderSecrets<T extends Pick<TenantPaymentProvider, 'secretKey' | 'accessToken' | 'webhookSecret' | 'certificado' | 'chavePix'>>(
  provider: T,
): T {
  const mask = (v: string | null) => (v ? '••••••••' : null);
  return {
    ...provider,
    secretKey: mask(provider.secretKey),
    accessToken: mask(provider.accessToken),
    webhookSecret: mask(provider.webhookSecret),
    certificado: mask(provider.certificado),
    chavePix: mask(provider.chavePix),
  };
}
