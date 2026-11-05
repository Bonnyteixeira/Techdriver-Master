import { BadRequestException } from '@nestjs/common';
import { MetodosCorridaService, PIX_EXPIRACAO_PADRAO_MIN, metodoLiberadoNaFranquia } from './metodos-corrida.service';
import { NenhumGatewayConfiguradoError } from './payment-router.service';
import { ContextoNegocio, MetodoPagamento } from './entities/payment-routing-rule.entity';
import { PagamentoMetodo } from '../corridas/entities/corrida.entity';
import { AsaasAdapter } from './adapters/asaas.adapter';
import { EfiAdapter } from './adapters/efi.adapter';
import { MercadoPagoAdapter } from './adapters/mercado-pago.adapter';
import { PagarmeAdapter } from './adapters/pagarme.adapter';
import { PagBankAdapter } from './adapters/pagbank.adapter';
import { StripeAdapter } from './adapters/stripe.adapter';
import { IPaymentProvider } from './interfaces/payment-provider.interface';

const stripe = {
  adapter: { code: 'STRIPE' },
  tenantPaymentProvider: { id: 'tpp-stripe', pixExpiracaoMinutos: null },
  credentials: { ambiente: 'Sandbox', publicKey: ' pk_test_123 ', secretKey: 'sk_test_SEGREDO' },
};
const mp = {
  adapter: { code: 'MERCADO_PAGO' },
  tenantPaymentProvider: { id: 'tpp-mp', pixExpiracaoMinutos: 20 },
  credentials: { ambiente: 'Sandbox', accessToken: 'TEST-segredo' },
};

describe('MetodosCorridaService (CAP-02 / RN-045)', () => {
  let tenantsRepo: { findOne: jest.Mock };
  let router: { resolverCadeiaObrigatoria: jest.Mock };
  let svc: MetodosCorridaService;

  beforeEach(() => {
    tenantsRepo = { findOne: jest.fn().mockResolvedValue({ id: 't1', enabledPaymentMethods: null }) };
    router = {
      resolverCadeiaObrigatoria: jest.fn(async (_t: string, contexto: ContextoNegocio, metodo: MetodoPagamento) => {
        expect(contexto).toBe(ContextoNegocio.CORRIDA);
        if (metodo === MetodoPagamento.PIX) return [mp];
        return [stripe];
      }),
    };
    svc = new MetodosCorridaService(tenantsRepo as any, router as any);
  });

  it('CAP-02 — devolve o provider de cartão e só a chave PÚBLICA (nunca a secreta)', async () => {
    const cfg = await svc.configuracao('t1');
    expect(cfg.cartao).toEqual({ provider: 'STRIPE', tenantPaymentProviderId: 'tpp-stripe', chavePublica: 'pk_test_123' });
    expect(JSON.stringify(cfg)).not.toContain('sk_test_SEGREDO');
    expect(JSON.stringify(cfg)).not.toContain('TEST-segredo');
    expect(cfg.pix).toEqual({ provider: 'MERCADO_PAGO', expiraEmMinutos: 20 });
  });

  it('cartão exige pré-autorização e Pix exige a capacidade pix no roteador (CAP-01)', async () => {
    await svc.configuracao('t1');
    expect(router.resolverCadeiaObrigatoria).toHaveBeenCalledWith('t1', ContextoNegocio.CORRIDA, MetodoPagamento.CARTAO_CREDITO, 'preAutorizacao');
    expect(router.resolverCadeiaObrigatoria).toHaveBeenCalledWith('t1', ContextoNegocio.CORRIDA, MetodoPagamento.PIX, 'pix');
  });

  it('RN-045 — método fora de enabledPaymentMethods da franquia fica indisponível com motivo', async () => {
    tenantsRepo.findOne.mockResolvedValue({ id: 't1', enabledPaymentMethods: ['PIX', 'DINHEIRO'] });
    const cfg = await svc.configuracao('t1');
    const cartao = cfg.metodos.find((m) => m.metodo === PagamentoMetodo.CARTAO_CREDITO)!;
    expect(cartao.disponivel).toBe(false);
    expect(cartao.motivo).toMatch(/não aceita nesta cidade/);
    expect(cfg.cartao).toBeNull();
    expect(cfg.metodos.find((m) => m.metodo === PagamentoMetodo.PIX)!.disponivel).toBe(true);
  });

  it('COMP-F3-02 — dinheiro só com "aceito pagar em dinheiro" do passageiro', async () => {
    const cfg = await svc.configuracao('t1', { aceitaDinheiro: false });
    expect(cfg.metodos.find((m) => m.metodo === PagamentoMetodo.DINHEIRO)!.disponivel).toBe(false);
    await expect(svc.assertMetodoDisponivel('t1', PagamentoMetodo.DINHEIRO, { aceitaDinheiro: false })).rejects.toThrow(BadRequestException);
    await expect(svc.assertMetodoDisponivel('t1', PagamentoMetodo.DINHEIRO, { aceitaDinheiro: true })).resolves.toBeUndefined();
  });

  it('sem regra de roteamento (MEN-02) o método aparece indisponível — o app nunca oferece o que o servidor recusaria', async () => {
    router.resolverCadeiaObrigatoria.mockImplementation(async (_t: string, contexto: ContextoNegocio, metodo: MetodoPagamento) => {
      throw new NenhumGatewayConfiguradoError(contexto, metodo);
    });
    const cfg = await svc.configuracao('t1');
    expect(cfg.metodos.find((m) => m.metodo === PagamentoMetodo.PIX)!.disponivel).toBe(false);
    expect(cfg.cartao).toBeNull();
    await expect(svc.assertMetodoDisponivel('t1', PagamentoMetodo.CARTAO_CREDITO)).rejects.toThrow('indisponível');
  });

  it('validade do Pix: padrão do servidor quando o gateway não define', async () => {
    router.resolverCadeiaObrigatoria.mockResolvedValue([{ ...mp, tenantPaymentProvider: { id: 'tpp-mp', pixExpiracaoMinutos: null } }]);
    const cfg = await svc.configuracao('t1');
    expect(cfg.pix?.expiraEmMinutos).toBe(PIX_EXPIRACAO_PADRAO_MIN);
  });

  it('enabledPaymentMethods NULL = sem restrição (mesma regra do readiness)', () => {
    expect(metodoLiberadoNaFranquia(null, PagamentoMetodo.PIX)).toBe(true);
    expect(metodoLiberadoNaFranquia([], PagamentoMetodo.PIX)).toBe(false);
  });
});

// CAP-01 / GAP-01..06 — o que cada adapter declara. Cartão completo (D2) só no
// Stripe; os demais declaram a capacidade AUSENTE e o roteador os pula para
// cartão (nunca um Error genérico no meio da cobrança). Webhook sem
// assinatura sobre o corpo (Asaas, Efí, Pagar.me) confirma só por consulta.
describe('capacidades declaradas por adapter (CAP-01 / GAP-01..06)', () => {
  const adapters: IPaymentProvider[] = [new AsaasAdapter(), new EfiAdapter(), new MercadoPagoAdapter(), new PagarmeAdapter(), new PagBankAdapter(), new StripeAdapter()];

  it.each(adapters.map((a) => [a.code, a] as const))('%s declara todas as capacidades da interface', (_code, adapter) => {
    const c = adapter.capacidades();
    for (const k of ['pix', 'boleto', 'tokenizacaoCliente', 'cartaoSalvo', 'preAutorizacao', 'capturaParcial', 'estornoParcial', 'webhookAssinado', 'idempotencia', 'expiracaoPixMinutos']) {
      expect(typeof (c as any)[k]).toBe('boolean');
    }
  });

  it('só o Stripe tem cartão pelo SDK + pré-autorização; GAP-01..05 declaram ausente', () => {
    for (const a of adapters) {
      const c = a.capacidades();
      const completo = c.tokenizacaoCliente && c.preAutorizacao && c.cartaoSalvo;
      expect([a.code, completo]).toEqual([a.code, a.code === 'STRIPE']);
      if (!completo) expect(a.autorizar).toBeUndefined();
    }
  });

  it('CAP-12 — Asaas e Efí declaram webhook não assinado (confirmação por consulta)', () => {
    expect(new AsaasAdapter().capacidades().webhookAssinado).toBe(false);
    expect(new EfiAdapter().capacidades().webhookAssinado).toBe(false);
    expect(new MercadoPagoAdapter().capacidades().webhookAssinado).toBe(true);
    expect(new StripeAdapter().capacidades().webhookAssinado).toBe(true);
  });
});
