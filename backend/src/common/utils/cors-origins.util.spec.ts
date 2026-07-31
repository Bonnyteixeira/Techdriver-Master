import { getAllowedOrigins } from './cors-origins.util';

// P7/P9 (hardening): os gateways WebSocket usavam CORS aberto (`origin: '*'`)
// combinado com `credentials: true` — combinação insegura (doc/SECURITY.md
// §22). Esta função é a allowlist única, compartilhada entre CORS HTTP e
// WebSocket.

describe('getAllowedOrigins (P7/P9 — hardening)', () => {
  const original = { ...process.env };
  afterEach(() => { process.env = { ...original }; });

  it('inclui FRONTEND_URL e WEBSITE_URL configurados', () => {
    process.env.FRONTEND_URL = 'https://painel.techdriver.com.br';
    process.env.WEBSITE_URL = 'https://techdriver.com.br';
    process.env.NODE_ENV = 'production';

    const origins = getAllowedOrigins();
    expect(origins).toContain('https://painel.techdriver.com.br');
    expect(origins).toContain('https://techdriver.com.br');
  });

  it('em produção, NÃO inclui origins de localhost residuais de dev', () => {
    process.env.FRONTEND_URL = 'https://painel.techdriver.com.br';
    process.env.WEBSITE_URL = 'https://techdriver.com.br';
    process.env.NODE_ENV = 'production';

    const origins = getAllowedOrigins();
    expect(origins).not.toContain('http://localhost:5173');
    expect(origins).not.toContain('http://localhost:3000');
  });

  it('fora de produção, inclui os localhosts de dev além das URLs configuradas', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.FRONTEND_URL;
    delete process.env.WEBSITE_URL;

    const origins = getAllowedOrigins();
    expect(origins).toContain('http://localhost:5173');
    expect(origins).toContain('http://localhost:3000');
  });

  it('nunca inclui um curinga "*"', () => {
    const origins = getAllowedOrigins();
    expect(origins).not.toContain('*');
  });
});
