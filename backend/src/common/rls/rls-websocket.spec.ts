import * as fs from 'node:fs';
import * as path from 'node:path';
import { INTERCEPTORS_METADATA } from '@nestjs/common/constants';
import { RlsInterceptor } from './rls.interceptor';

// Interceptor global (APP_INTERCEPTOR) não alcança gateway WebSocket: o
// WsContextCreator do Nest monta os interceptors sem a config da aplicação.
// Todo @WebSocketGateway precisa declarar o RlsInterceptor na própria classe —
// senão os handlers rodam sem contexto RLS (achado do E2E da corrida,
// 2026-09-30) e quebram no corte do bypass. Este teste varre o src inteiro, então
// um gateway novo sem a declaração falha aqui.
describe('RLS — todo gateway WebSocket declara o RlsInterceptor', () => {
  const src = path.resolve(__dirname, '../..');
  const gateways: string[] = [];
  const varrer = (dir: string) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) varrer(p);
      else if (f.name.endsWith('.ts') && !f.name.endsWith('.spec.ts') && fs.readFileSync(p, 'utf8').includes('@WebSocketGateway(')) gateways.push(p);
    }
  };
  varrer(src);

  it('encontra os gateways do projeto', () => {
    expect(gateways.length).toBeGreaterThanOrEqual(2);
  });

  it.each(gateways.map((g) => [path.relative(src, g), g]))('%s', (_rotulo, arquivo) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require(arquivo);
    const classes = Object.values(mod).filter((v) => typeof v === 'function');
    const gateway = classes.find((c) => Reflect.getMetadata('websockets:is_gateway', c));
    expect(gateway).toBeDefined();
    const interceptors = Reflect.getMetadata(INTERCEPTORS_METADATA, gateway) ?? [];
    expect(interceptors).toContain(RlsInterceptor);
  });
});
