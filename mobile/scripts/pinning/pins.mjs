#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
//  Certificate pinning da API — gera, aplica e verifica os hashes SPKI reais.
//  Node ≥ 18, sem dependências, sem openssl (roda igual no Windows).
//
//    node scripts/pinning/pins.mjs extrair  [--host api.techdriver.com.br]
//    node scripts/pinning/pins.mjs aplicar  [--host …] [--raiz-backup "ISRG Root X2"] [--expiracao AAAA-MM-DD]
//    node scripts/pinning/pins.mjs verificar [--host …]      (exit ≠ 0 se o app NÃO conectaria)
//    node scripts/pinning/pins.mjs checar-build              (hook eas-build-pre-install)
//
//  POR QUE CA, E NÃO O CERTIFICADO FOLHA:
//  - O Caddy (docker/Caddyfile) renova o certificado Let's Encrypt a cada ~60
//    dias e, por padrão, GERA CHAVE NOVA em cada renovação → um pin na folha
//    derruba 100% dos apps instalados na primeira renovação.
//  - O Let's Encrypt emite a partir de VÁRIOS intermediários, sorteados
//    (R10–R14 / E5–E9) → pinar só o intermediário visto hoje também quebra.
//  - O iOS já está configurado com NSPinnedCAIdentities, que por definição só
//    aceita hashes de CA.
//  Então os pins são: a(s) RAIZ(ES) da cadeia validada + os intermediários
//  vistos + uma raiz de BACKUP de outra hierarquia (default: a outra raiz ISRG),
//  lida do repositório de raízes confiáveis do próprio Node. Android confere o
//  pin contra a cadeia validada inteira (inclui a âncora), iOS idem.
//
//  Saída única da verdade: mobile/config/api-pins.json (lido por app.config.js
//  no iOS) + o <pin-set> de android/.../network_security_config.xml, que este
//  script reescreve junto — os dois nunca divergem.
// ─────────────────────────────────────────────────────────────────────────────
import * as tls from 'node:tls';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { X509Certificate, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const RAIZ_MOBILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const cmd = args[0];
const JSON_PINS = flag('--json', path.join(RAIZ_MOBILE, 'config', 'api-pins.json'));
const XML_ANDROID = flag('--xml', path.join(RAIZ_MOBILE, 'android', 'app', 'src', 'main', 'res', 'xml', 'network_security_config.xml'));
const PLACEHOLDERS = new Set(['AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', '//////////////////////////////////////////8=']);
const morrer = (m) => { console.error(`✖ ${m}`); process.exit(1); };

const lerConfig = () => JSON.parse(fs.readFileSync(JSON_PINS, 'utf8'));
const HOST = flag('--host', fs.existsSync(JSON_PINS) ? lerConfig().dominio : 'api.techdriver.com.br');

// SPKI SHA-256 em base64 — o MESMO valor que `openssl x509 -pubkey | openssl
// pkey -pubin -outform der | openssl dgst -sha256 -binary | base64` produz.
const spki = (x509) => createHash('sha256').update(x509.publicKey.export({ type: 'spki', format: 'der' })).digest('base64');
const cn = (dn) => (dn.match(/CN=([^\n,]+)/) || [])[1] || dn.split('\n')[0];

function cadeiaServida(host, porta = 443) {
  return new Promise((resolve, reject) => {
    const s = tls.connect({ host, port: porta, servername: host, rejectUnauthorized: true, timeout: 10000 }, () => {
      const chain = [];
      let c = s.getPeerCertificate(true);
      const vistos = new Set();
      while (c && c.raw && !vistos.has(c.fingerprint256)) {
        vistos.add(c.fingerprint256);
        const x = new X509Certificate(c.raw);
        chain.push({ subject: cn(x.subject), issuer: cn(x.issuer), validoAte: new Date(x.validTo).toISOString().slice(0, 10), spki: spki(x), ca: x.ca, autoassinado: x.subject === x.issuer });
        c = c.issuerCertificate;
      }
      s.end();
      resolve(chain.map((e, i) => ({ ...e, papel: i === 0 ? 'folha' : e.autoassinado ? 'raiz' : 'intermediario' })));
    });
    s.on('error', reject);
    s.on('timeout', () => { s.destroy(); reject(new Error(`timeout conectando em ${host}:${porta}`)); });
  });
}

function raizDoRepositorio(nomeCN) {
  for (const pem of tls.rootCertificates) {
    const x = new X509Certificate(pem);
    if (cn(x.subject) === nomeCN) return { subject: nomeCN, issuer: nomeCN, validoAte: new Date(x.validTo).toISOString().slice(0, 10), spki: spki(x), papel: 'raiz-backup' };
  }
  return null;
}

// P0-24 — as variantes debug/debugOptimized sobrepõem o XML (só para liberar
// HTTP local); o domain-config/pin-set delas é mantido igual ao do main.
const XML_ANDROID_VARIANTES = ['debug', 'debugOptimized']
  .map((v) => path.join(RAIZ_MOBILE, 'android', 'app', 'src', v, 'res', 'xml', 'network_security_config.xml'));

function reescreverAndroid(dominio, pins, expiracao) {
  for (const arq of [XML_ANDROID, ...XML_ANDROID_VARIANTES.filter((a) => fs.existsSync(a) && !args.includes('--xml'))]) reescreverXmlAndroid(arq, dominio, pins, expiracao);
}

function reescreverXmlAndroid(XML_ANDROID, dominio, pins, expiracao) {
  const xml = fs.readFileSync(XML_ANDROID, 'utf8');
  const bloco = /<domain-config cleartextTrafficPermitted="false">[\s\S]*?<\/domain-config>/;
  if (!bloco.test(xml)) morrer(`bloco <domain-config cleartextTrafficPermitted="false"> não encontrado em ${XML_ANDROID}`);
  const novo = [
    '<domain-config cleartextTrafficPermitted="false">',
    `        <domain includeSubdomains="true">${dominio}</domain>`,
    `        <!-- Gerado por mobile/scripts/pinning/pins.mjs em ${new Date().toISOString().slice(0, 10)} — não editar à mão. -->`,
    `        <pin-set expiration="${expiracao}">`,
    ...pins.map((p) => `            <!-- ${p.papel}: ${p.subject} (válido até ${p.validoAte}) -->\n            <pin digest="SHA-256">${p.spki}</pin>`),
    '        </pin-set>',
    '    </domain-config>',
  ].join('\n');
  fs.writeFileSync(XML_ANDROID, xml.replace(bloco, novo));
}

function pinsAndroid() {
  const xml = fs.readFileSync(XML_ANDROID, 'utf8');
  const bloco = (xml.match(/<domain-config cleartextTrafficPermitted="false">[\s\S]*?<\/domain-config>/) || [''])[0];
  return {
    dominio: (bloco.match(/<domain[^>]*>([^<]+)<\/domain>/) || [])[1],
    expiracao: (bloco.match(/expiration="([^"]+)"/) || [])[1],
    pins: [...bloco.matchAll(/<pin digest="SHA-256">([^<]+)<\/pin>/g)].map((m) => m[1]),
  };
}

// Consistência + qualidade da configuração local (sem rede).
function problemasLocais() {
  const p = [];
  const cfg = lerConfig();
  const and = pinsAndroid();
  const ios = cfg.pins.map((x) => x.spki);
  if (ios.some((h) => PLACEHOLDERS.has(h)) || and.pins.some((h) => PLACEHOLDERS.has(h))) p.push('pins ainda são PLACEHOLDER — rode "aplicar" contra o certificado real de produção');
  if (ios.length < 2) p.push(`só ${ios.length} pin(s) — mínimo 2 (principal + backup) para não brickar o app numa troca de CA`);
  if (cfg.dominio !== and.dominio) p.push(`domínio diverge: api-pins.json=${cfg.dominio} × Android=${and.dominio}`);
  if ([...ios].sort().join() !== [...and.pins].sort().join()) p.push('pins divergem entre api-pins.json (iOS) e network_security_config.xml (Android)');
  const dias = (Date.parse(and.expiracao) - Date.now()) / 864e5;
  if (!(dias > 30)) p.push(`pin-set do Android expira em ${Math.floor(dias)} dia(s) (${and.expiracao}) — após expirar o Android deixa de exigir o pin`);
  return p;
}

switch (cmd) {
  case 'extrair': {
    const chain = await cadeiaServida(HOST);
    console.log(`Cadeia VALIDADA de ${HOST}:443\n`);
    for (const c of chain) console.log(`  ${c.papel.padEnd(14)} ${c.spki}  ${c.subject}  (até ${c.validoAte})`);
    console.log('\nPins recomendados (nunca a folha): todos os não-folha acima + uma raiz de backup (ver "aplicar").');
    break;
  }
  case 'aplicar': {
    const chain = await cadeiaServida(HOST);
    const cas = chain.filter((c) => c.papel !== 'folha');
    if (!cas.length) morrer('a cadeia servida não tem CA além da folha — certificado autoassinado? Não dá para pinar CA.');
    const raiz = cas.find((c) => c.papel === 'raiz');
    const nomeBackup = flag('--raiz-backup', raiz?.subject === 'ISRG Root X2' ? 'ISRG Root X1' : 'ISRG Root X2');
    const backup = raizDoRepositorio(nomeBackup);
    if (!backup) morrer(`raiz de backup "${nomeBackup}" não está no repositório de raízes do Node — passe --raiz-backup "<CN de uma raiz confiável>"`);
    const pins = [...cas, backup].filter((p, i, a) => a.findIndex((q) => q.spki === p.spki) === i)
      .map(({ spki: h, papel, subject, validoAte }) => ({ spki: h, papel, subject, validoAte }));
    const exp = flag('--expiracao', new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10));
    fs.mkdirSync(path.dirname(JSON_PINS), { recursive: true });
    fs.writeFileSync(JSON_PINS, JSON.stringify({ dominio: HOST, geradoEm: new Date().toISOString(), expiracao: exp, pins }, null, 2) + '\n');
    reescreverAndroid(HOST, pins, exp);
    console.log(`✔ ${pins.length} pins aplicados (iOS: ${path.relative(RAIZ_MOBILE, JSON_PINS)} · Android: ${path.relative(RAIZ_MOBILE, XML_ANDROID)})`);
    for (const p of pins) console.log(`  ${p.papel.padEnd(14)} ${p.spki}  ${p.subject}`);
    const r = problemasLocais();
    if (r.length) morrer(r.join('; '));
    console.log('➜ agora: "verificar" e commitar os 2 arquivos antes do eas build de produção.');
    break;
  }
  case 'verificar': {
    const problemas = problemasLocais();
    const chain = await cadeiaServida(HOST).catch((e) => { problemas.push(`não conectou em ${HOST}: ${e.message}`); return []; });
    const servidos = new Set(chain.map((c) => c.spki));
    const cfg = lerConfig();
    const casam = cfg.pins.filter((p) => servidos.has(p.spki));
    if (chain.length && !casam.length) problemas.push(`NENHUM pin configurado aparece na cadeia servida por ${HOST} — o app NÃO conectaria`);
    if (chain.some((c) => c.papel === 'folha' && cfg.pins.some((p) => p.spki === c.spki))) problemas.push('um pin é o da FOLHA — quebra na próxima renovação do Let\'s Encrypt');
    if (problemas.length) { problemas.forEach((x) => console.error(`✖ ${x}`)); process.exit(1); }
    console.log(`✔ ${HOST}: ${casam.length} de ${cfg.pins.length} pins casam com a cadeia servida (${casam.map((c) => c.subject).join(', ')}); iOS e Android consistentes; expira ${pinsAndroid().expiracao}.`);
    break;
  }
  case 'checar-build': {
    // Rodado pelo EAS antes do npm install (script eas-build-pre-install).
    // Só BARRA o profile de produção — preview/dev seguem com aviso.
    const perfil = process.env.EAS_BUILD_PROFILE || '(local)';
    const exigir = process.env.TD_EXIGIR_PINS_REAIS === '1';
    const problemas = problemasLocais();
    if (!problemas.length) { console.log(`✔ pinning OK para o build "${perfil}"`); break; }
    const msg = `pinning (${perfil}): ${problemas.join('; ')}`;
    if (exigir) morrer(`${msg}\n  Build de PRODUÇÃO bloqueado: rode "node scripts/pinning/pins.mjs aplicar" com o domínio real no ar.`);
    console.warn(`⚠ ${msg} — seguindo (profile não é de produção)`);
    break;
  }
  default:
    console.log('uso: node scripts/pinning/pins.mjs {extrair|aplicar|verificar|checar-build} [--host H] [--raiz-backup CN] [--expiracao AAAA-MM-DD] [--json P] [--xml P]');
    process.exit(cmd ? 2 : 0);
}
