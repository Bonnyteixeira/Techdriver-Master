import { ValidationPipe } from '@nestjs/common';
import { UpdateTenantPaymentProviderDto } from './update-tenant-payment-provider.dto';

// Achado real (Auditoria Enterprise Platinum — Mass Assignment): PATCH
// /payment-providers/gateways/:id aceitava `status` no corpo, deixando
// qualquer TENANT_ADMIN/MANAGER/FINANCIAL_ADMIN forçar um gateway pra
// "ATIVO" sem passar por testar() (o único caminho que de fato valida a
// credencial no provedor real) — inclusive revertendo um "ERRO" legítimo que
// o Payment Router usa pra decidir se roteia dinheiro de verdade. Prova
// end-to-end usando o mesmo ValidationPipe({ whitelist: true }) real do
// main.ts: `status` enviado no corpo deve ser descartado silenciosamente.
describe('UpdateTenantPaymentProviderDto — mass assignment (status)', () => {
  const pipe = new ValidationPipe({ whitelist: true });
  const metadata = { type: 'body' as const, metatype: UpdateTenantPaymentProviderDto };

  it('descarta o campo status enviado no corpo, mesmo com valor válido do enum', async () => {
    const result = await pipe.transform({ nome: 'Novo nome', status: 'ATIVO' }, metadata);
    expect(result).toEqual({ nome: 'Novo nome' });
    expect((result as any).status).toBeUndefined();
  });

  it('permite atualizar campos legítimos normalmente', async () => {
    const result = await pipe.transform({ nome: 'Gateway X', descricao: 'desc' }, metadata);
    expect(result).toEqual({ nome: 'Gateway X', descricao: 'desc' });
  });
});
