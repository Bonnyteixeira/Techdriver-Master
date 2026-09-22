import { assertPublicUrl } from './ssrf-guard.util';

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

  it('rejeita IPv6 loopback e unique-local', async () => {
    await expect(assertPublicUrl('http://[::1]')).rejects.toThrow();
    await expect(assertPublicUrl('http://[fd00::1]')).rejects.toThrow();
  });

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
