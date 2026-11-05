// P0-01 / CAP-10 — cadastro do cartão pelo SDK do gateway no aparelho.
import { cadastrarCartaoNoAparelho, SdkCartao, ApiCartao } from './cadastroCartao';

const preparado = { provider: 'STRIPE', tenantPaymentProviderId: 'gw-1', chavePublica: 'pk_test_abc', clientSecret: 'seti_1_secret_x', setupId: 'seti_1' };
const cartao = { id: 'c1', brand: 'visa', last4: '4242', holderName: null, expMonth: 12, expYear: 2030, isPrincipal: true, tipo: 'CREDITO' as const };

function montar(over: Partial<SdkCartao> = {}, apiOver: Partial<ApiCartao> = {}) {
  const sdk: SdkCartao = {
    initStripe: jest.fn().mockResolvedValue(undefined),
    initPaymentSheet: jest.fn().mockResolvedValue({}),
    presentPaymentSheet: jest.fn().mockResolvedValue({}),
    ...over,
  };
  const api: ApiCartao = {
    prepararCartao: jest.fn().mockResolvedValue(preparado),
    confirmarCartao: jest.fn().mockResolvedValue(cartao),
    ...apiOver,
  };
  return { sdk, api };
}

describe('P0-01 — cadastro do cartão no aparelho', () => {
  it('usa a chave PÚBLICA do servidor e o SetupIntent; o backend recebe só o setupId', async () => {
    const { sdk, api } = montar();
    const r = await cadastrarCartaoNoAparelho(sdk, api, { tipo: 'CREDITO' });
    expect(sdk.initStripe).toHaveBeenCalledWith({ publishableKey: 'pk_test_abc' });
    expect(sdk.initPaymentSheet).toHaveBeenCalledWith(expect.objectContaining({ setupIntentClientSecret: 'seti_1_secret_x' }));
    expect(api.confirmarCartao).toHaveBeenCalledWith('seti_1', 'CREDITO');
    expect(r).toEqual({ ok: true, cartao });
  });

  it('nada de PAN/CVV: a confirmação leva exatamente (setupId, tipo)', async () => {
    const { sdk, api } = montar();
    await cadastrarCartaoNoAparelho(sdk, api, { tipo: 'DEBITO' });
    const args = (api.confirmarCartao as jest.Mock).mock.calls[0];
    expect(args).toEqual(['seti_1', 'DEBITO']);
  });

  it('passageiro fechou a folha do SDK → cancelado, sem confirmar no servidor', async () => {
    const { sdk, api } = montar({ presentPaymentSheet: jest.fn().mockResolvedValue({ error: { code: 'Canceled', message: 'x' } }) });
    const r = await cadastrarCartaoNoAparelho(sdk, api);
    expect(r).toEqual({ ok: false, cancelado: true });
    expect(api.confirmarCartao).not.toHaveBeenCalled();
  });

  it('cartão recusado no SDK mostra a mensagem do gateway', async () => {
    const { sdk, api } = montar({ presentPaymentSheet: jest.fn().mockResolvedValue({ error: { code: 'Failed', message: 'Seu cartão foi recusado.' } }) });
    expect(await cadastrarCartaoNoAparelho(sdk, api)).toEqual({ ok: false, cancelado: false, erro: 'Seu cartão foi recusado.' });
  });

  it('gateway de cartão sem SDK no app (ex.: Asaas) → recusa explícita, nunca formulário próprio', async () => {
    const { sdk, api } = montar({}, { prepararCartao: jest.fn().mockResolvedValue({ ...preparado, provider: 'ASAAS' }) });
    const r = await cadastrarCartaoNoAparelho(sdk, api);
    expect(r).toMatchObject({ ok: false, cancelado: false });
    expect(sdk.initStripe).not.toHaveBeenCalled();
  });

  it('sem gateway de cartão na cidade → mensagem do servidor', async () => {
    const { sdk, api } = montar({}, {
      prepararCartao: jest.fn().mockRejectedValue({ response: { data: { message: 'Nenhum gateway configurado para CORRIDA/CARTAO_CREDITO.' } } }),
    });
    expect(await cadastrarCartaoNoAparelho(sdk, api)).toEqual({ ok: false, cancelado: false, erro: 'Nenhum gateway configurado para CORRIDA/CARTAO_CREDITO.' });
  });
});
