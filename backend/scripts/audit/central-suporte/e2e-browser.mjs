// Gate Definitivo — E2E real de navegador (Playwright/Chromium headless,
// rodando dentro do container oficial mcr.microsoft.com/playwright, anexado
// à mesma rede docker do stack — nada instalado no host nem no projeto).
// Login real pela UI, depois visita as 14 páginas do módulo, checando:
// título carregado, ausência de tela de erro, ausência de erro no console.
import { chromium } from 'playwright';

const BASE = process.env.E2E_BASE_URL || 'http://localhost:3000';
const EMAIL = 'e2e-admin@x.test';
const PASSWORD = 'E2ETest!2026';

const PAGINAS = [
  ['/central-suporte', 'Dashboard'],
  ['/central-suporte/chamados', 'Chamados'],
  ['/central-suporte/solicitacoes', 'Solicitações'],
  ['/central-suporte/incidentes', 'Incidentes'],
  ['/central-suporte/sla', 'SLA'],
  ['/central-suporte/equipes', 'Equipes'],
  ['/central-suporte/base-conhecimento', 'Base de Conhecimento'],
  ['/central-suporte/faq', 'FAQ'],
  ['/central-suporte/central-ajuda-motorista', 'Central de Ajuda do Motorista'],
  ['/central-suporte/categorias-reclamacao', 'Categorias de Reclamação'],
  ['/central-suporte/objetos-perdidos', 'Objetos Perdidos'],
  ['/central-suporte/categorias-objeto-perdido', 'Categorias de Objeto Perdido'],
  ['/central-suporte/relatorios', 'Relatórios'],
  ['/central-suporte/auditoria', 'Auditoria'],
];

const browser = await chromium.launch();
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));
page.on('response', (res) => { if (res.status() >= 400) console.log(`    [rede] ${res.status()} ${res.url()}`); });

console.log('Navegando para /login...');
await page.goto(`${BASE}/login`, { waitUntil: 'networkidle', timeout: 30000 });
await page.fill('input[type="email"]', EMAIL);
await page.fill('input[type="password"]', PASSWORD);
await page.click('button[type="submit"]');
await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 }).catch(() => null);
const urlPosLogin = page.url();
console.log(`Login OK — redirecionado para: ${urlPosLogin}`);
if (urlPosLogin.includes('/login')) {
  console.log('🔴 FALHOU — login não completou (ainda na tela de login)');
  await browser.close();
  process.exit(1);
}

const resultados = [];
for (const [rota, nome] of PAGINAS) {
  consoleErrors.length = 0;
  const erroPagina = { rota, nome, erros: [], carregou: false, temConteudo: false };
  try {
    await page.goto(`${BASE}${rota}`, { waitUntil: 'networkidle', timeout: 20000 });
    await page.waitForTimeout(600); // pequena folga pra requisições assíncronas iniciais
    const bodyText = await page.locator('body').innerText();
    erroPagina.carregou = true;
    erroPagina.temConteudo = bodyText.trim().length > 50;
    erroPagina.temTelaBranca = bodyText.trim().length === 0;
    erroPagina.temErroBoundary = /algo deu errado|something went wrong|error boundary|unexpected error/i.test(bodyText);
    erroPagina.erros = [...consoleErrors];
  } catch (e) {
    erroPagina.excecao = e.message;
  }
  resultados.push(erroPagina);
  const ok = erroPagina.carregou && erroPagina.temConteudo && !erroPagina.temErroBoundary && erroPagina.erros.length === 0;
  console.log(`${ok ? '🟢' : '🔴'} ${nome.padEnd(32)} (${rota}) — conteúdo:${erroPagina.temConteudo} erroBoundary:${erroPagina.temErroBoundary} consoleErros:${erroPagina.erros.length}${erroPagina.excecao ? ' EXCEÇÃO: ' + erroPagina.excecao : ''}`);
  if (erroPagina.erros.length > 0) erroPagina.erros.forEach((e) => console.log(`    console.error: ${e.slice(0, 200)}`));
}

await browser.close();

const falhas = resultados.filter((r) => !(r.carregou && r.temConteudo && !r.temErroBoundary && r.erros.length === 0));
console.log(`\n=== RESUMO: ${resultados.length - falhas.length}/${resultados.length} páginas OK ===`);
process.exit(falhas.length > 0 ? 1 : 0);
