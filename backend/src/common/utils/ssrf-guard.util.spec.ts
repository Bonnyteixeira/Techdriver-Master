import { assertPublicUrl, hostInternoPermitido } from './ssrf-guard.util';

// DNS simulado: "evolution" e "postgres" resolvem para IP da rede Docker.
jest.mock('dns/promises', () => ({
  lookup: jest.fn(async (host: string) => {
    if (host === 'evolution' || host === 'postgres') return [{ address: '172.18.0.9', family: 4 }];
    throw new Error('ENOTFOUND');
  }),
}));

describe('SSRF_ALLOWED_INTERNAL_HOSTS (Evolution API no compose)', () => {
  const antes = process.env.SSRF_ALLOWED_INTERNAL_HOSTS;
  afterEach(() => { process.env.SSRF_ALLOWED_INTERNAL_HOSTS = antes; });

  it('sem a variável, host interno continua bloqueado', async () => {
    delete process.env.SSRF_ALLOWED_INTERNAL_HOSTS;
    await expect(assertPublicUrl('http://evolution:8080')).rejects.toThrow('Endereço não permitido (rede interna/reservada).');
  });

  it('libera SÓ o host listado, preso ao IP resolvido', async () => {
    process.env.SSRF_ALLOWED_INTERNAL_HOSTS = 'evolution';
    await expect(assertPublicUrl('http://evolution:8080/instance/connect/x')).resolves.toEqual([{ address: '172.18.0.9', family: 4 }]);
    await expect(assertPublicUrl('http://postgres:5432')).rejects.toThrow('Endereço não permitido (rede interna/reservada).');
  });

  it('nunca libera IP literal nem localhost, mesmo se listados', () => {
    process.env.SSRF_ALLOWED_INTERNAL_HOSTS = '127.0.0.1, localhost, 169.254.169.254, EVOLUTION';
    expect(hostInternoPermitido('127.0.0.1')).toBe(false);
    expect(hostInternoPermitido('localhost')).toBe(false);
    expect(hostInternoPermitido('169.254.169.254')).toBe(false);
    expect(hostInternoPermitido('evolution')).toBe(true);
  });
});

describe('assertPublicUrl (achado real — SSRF em testWhatsApp/urlBase)', () => {
  it('rejeita esquemas diferentes de http/https', async () => {
    await expect(assertPublicUrl('file:///etc/passwd')).rejects.toThrow();
  });

  it('rejeita localhost', async () => {
    await expect(assertPublicUrl('http://localhost:3001/api/v1/health')).rejects.toThrow();
  });

  it('rejeita IPv4 loopback', async () => {
    await expect(assertPublicUrl('http://127.0.0.1:5432')).rejects.toThrow();
  });

  it('rejeita faixas privadas RFC1918', async () => {
    await expect(assertPublicUrl('http://10.0.0.5')).rejects.toThrow();
    await expect(assertPublicUrl('http://172.20.0.10')).rejects.toThrow();
    await expect(assertPublicUrl('http://192.168.1.1')).rejects.toThrow();
  });

  it('rejeita o endereço de metadata de nuvem (169.254.169.254)', async () => {
    await expect(assertPublicUrl('http://169.254.169.254/latest/meta-data/')).rejects.toThrow();
  });

  // Barrados pela checagem de REDE INTERNA — não por falha de DNS. Antes do fix
  // dos colchetes, estes casos só "passavam" porque dns.lookup('[::1]') falhava.
  it.each(['http://[::1]', 'http://[fd00::1]', 'http://[fe80::1]', 'http://[::ffff:127.0.0.1]', 'http://[::ffff:10.0.0.1]'])(
    'rejeita IPv6 interno %s como rede interna (não como DNS)',
    async (url) => {
      await expect(assertPublicUrl(url)).rejects.toThrow('Endereço não permitido (rede interna/reservada).');
    },
  );

  it('aceita um IP público direto e devolve o(s) endereço(s) resolvidos', async () => {
    await expect(assertPublicUrl('http://8.8.8.8')).resolves.toEqual([{ address: '8.8.8.8', family: 4 }]);
  });

  // Fechamento pra produção (2026-09-22) — a função agora devolve o IP
  // validado pra o chamador reutilizar na conexão real (fecha o TOCTOU de
  // DNS rebinding entre a validação e o fetch).
  it('devolve o endereço IPv6 público com a família correta', async () => {
    await expect(assertPublicUrl('http://[2001:4860:4860::8888]')).resolves.toEqual([
      { address: '2001:4860:4860::8888', family: 6 },
    ]);
  });
});
