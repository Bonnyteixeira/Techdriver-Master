import fs from 'fs';
import path from 'path';
import { acaoNavegacao } from './navigationRef';
import { Routes } from './routes';

// Achado real (2026-11-17, revisão do mobile): no React Navigation 7 um
// `navigationRef.navigate('TelaAninhada')` disparado na raiz não desce aos
// navegadores filhos — a ação era descartada em silêncio. O motorista aceitava
// a oferta e a tela da corrida não abria; a retomada e o toque no push também
// não levavam a lugar nenhum.
describe('acaoNavegacao — navegação de fora dos navegadores da sessão', () => {
  it('motorista: aceitar a oferta navega até DriverRoot com a tela da corrida como filha', () => {
    expect(acaoNavegacao(Routes.DRIVER_ROOT, Routes.DRIVER_RIDE_ACTIVE)).toEqual({
      nome: Routes.DRIVER_ROOT, params: { screen: Routes.DRIVER_RIDE_ACTIVE },
    });
  });

  it('passageiro: retomada leva a PassengerRoot › tela da corrida com os params', () => {
    expect(acaoNavegacao(Routes.PASSENGER_ROOT, Routes.PASSENGER_RIDE_ACTIVE, { rideId: 'c1' })).toEqual({
      nome: Routes.PASSENGER_ROOT, params: { screen: Routes.PASSENGER_RIDE_ACTIVE, params: { rideId: 'c1' } },
    });
  });

  it('fora de uma sessão (Auth/Onboarding) ou navegando para a própria raiz, navega direto', () => {
    expect(acaoNavegacao(Routes.AUTH, Routes.LOGIN)).toEqual({ nome: Routes.LOGIN, params: undefined });
    expect(acaoNavegacao(undefined, Routes.DRIVER_HOME)).toEqual({ nome: Routes.DRIVER_HOME, params: undefined });
    expect(acaoNavegacao(Routes.DRIVER_ROOT, Routes.DRIVER_ROOT)).toEqual({ nome: Routes.DRIVER_ROOT, params: undefined });
  });
});

// Trava de regressão: ninguém fora de navigationRef.ts chama
// navigationRef.navigate direto (é exatamente o padrão que quebrava).
describe('trava — navigationRef.navigate só dentro de navegarNoApp()', () => {
  it('nenhum arquivo do app usa navigationRef.navigate diretamente', () => {
    const src = path.join(__dirname, '..');
    const ofensores: string[] = [];
    const walk = (d: string) => {
      for (const f of fs.readdirSync(d)) {
        const p = path.join(d, f);
        if (fs.statSync(p).isDirectory()) { if (f !== 'node_modules') walk(p); continue; }
        if (!/\.tsx?$/.test(f) || /\.test\.tsx?$/.test(f) || p.endsWith(path.join('navigation', 'navigationRef.ts'))) continue;
        const t = fs.readFileSync(p, 'utf8');
        t.split('\n').forEach((linha, i) => {
          if (/navigationRef\.navigate\b|\(navigationRef\.navigate\b/.test(linha) && !linha.trim().startsWith('//')) {
            ofensores.push(`${path.relative(src, p)}:${i + 1}`);
          }
        });
      }
    };
    walk(src);
    expect(ofensores).toEqual([]);
  });
});
