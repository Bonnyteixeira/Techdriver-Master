import { PartialType } from '@nestjs/swagger';
import { CreateTenantPaymentProviderDto } from './create-tenant-payment-provider.dto';

// Achado real (Auditoria Enterprise Platinum — Mass Assignment): `status`
// era um campo editável do DTO, mas NUNCA é exposto como campo editável na
// tela (o frontend só o exibe como badge de leitura — `gateways/index.tsx`,
// nenhum toggle chama update() com `status`) — o único caminho legítimo pra
// "ATIVO" é `TenantPaymentProvidersService.testar()`, que de fato chama o
// provedor real. Com o campo no DTO, um PATCH direto (`{"status":"ATIVO"}`)
// deixava qualquer TENANT_ADMIN/MANAGER/FINANCIAL_ADMIN marcar um gateway
// como ativo sem nenhuma validação de credencial — inclusive revertendo um
// "ERRO" legítimo detectado pelo teste real, o que o Payment Router usa
// (`provider.status !== 'ATIVO'`) pra decidir se roteia dinheiro de verdade
// pra aquele gateway. Removido do DTO — com `whitelist: true` global
// (main.ts), o campo agora é descartado silenciosamente se enviado.
export class UpdateTenantPaymentProviderDto extends PartialType(CreateTenantPaymentProviderDto) {}
