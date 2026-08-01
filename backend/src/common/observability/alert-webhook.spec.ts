import { sendAlert } from './alert-webhook';

describe('sendAlert (pendência P1 — alertas operacionais)', () => {
  const originalUrl = process.env.ALERT_WEBHOOK_URL;
  const originalFetch = global.fetch;

  afterEach(() => {
    process.env.ALERT_WEBHOOK_URL = originalUrl;
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  it('não chama fetch quando ALERT_WEBHOOK_URL não está configurada', async () => {
    delete process.env.ALERT_WEBHOOK_URL;
    global.fetch = jest.fn();
    await sendAlert('teste');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('faz POST pro webhook com o payload {text} quando configurada', async () => {
    process.env.ALERT_WEBHOOK_URL = 'https://hooks.example.com/webhook';
    const mockFetch = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = mockFetch as any;

    await sendAlert('PostgreSQL está indisponível.', 'critical');

    expect(mockFetch).toHaveBeenCalledWith(
      'https://hooks.example.com/webhook',
      expect.objectContaining({ method: 'POST' }),
    );
    const body = JSON.parse((mockFetch.mock.calls[0][1] as any).body);
    expect(body.text).toContain('PostgreSQL está indisponível.');
    expect(body.text).toContain('CRITICAL');
  });

  it('nunca lança, mesmo se o fetch falhar', async () => {
    process.env.ALERT_WEBHOOK_URL = 'https://hooks.example.com/webhook';
    global.fetch = jest.fn().mockRejectedValue(new Error('rede fora do ar')) as any;
    await expect(sendAlert('teste')).resolves.toBeUndefined();
  });
});
