// `npm run dev` da raiz: sobe o Site institucional (porta de entrada, abre no
// navegador) e o Painel Master juntos. O botão "Área do Cliente" do site leva
// ao login do painel. Ctrl+C derruba os dois.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = join(raiz, 'site');
// Comando como string única + shell: o npm no Windows é um .cmd, que só roda
// via shell (e passar array de args com shell dispara o aviso DEP0190).
const opcoes = (cwd) => ({ cwd, stdio: 'inherit', shell: true });

if (!existsSync(join(site, 'node_modules'))) {
  console.log('[site] instalando dependências (primeira execução)...');
  const r = spawnSync('npm ci --no-audit --no-fund', opcoes(site));
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// O link "Área do Cliente" aponta para :5173. Se a porta já está em uso (ex.:
// painel já rodando em outro terminal), reaproveita em vez de o Vite cair
// silenciosamente para outra porta e o link do site ficar quebrado.
const portaOcupada = (porta) =>
  new Promise((resolve) => {
    const s = createConnection({ port: porta, host: '127.0.0.1' });
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('error', () => resolve(false));
  });

const processos = [spawn('npm run dev', opcoes(site))];
if (await portaOcupada(5173)) {
  console.log('[painel] porta 5173 já em uso — usando o painel que já está rodando.');
} else {
  processos.push(spawn('npm run dev:painel -- --strictPort', opcoes(raiz)));
}

let encerrando = false;
const encerrar = (codigo) => {
  if (encerrando) return;
  encerrando = true;
  for (const p of processos) if (p.exitCode === null) p.kill();
  process.exit(codigo);
};

for (const p of processos) p.on('exit', (codigo) => encerrar(codigo ?? 0));
process.on('SIGINT', () => encerrar(0));
process.on('SIGTERM', () => encerrar(0));
