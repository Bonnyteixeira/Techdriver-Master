/**
 * @jest-environment node
 */
// P0-24 (parte executável) e T-07 — configuração nativa Android versionada
// em mobile/android (mantida à mão; o prebuild do Android é pulado).
import * as fs from 'fs';
import * as path from 'path';

const ANDROID = path.join(__dirname, '..', '..', '..', 'android', 'app', 'src');
const ler = (rel: string) => fs.readFileSync(path.join(ANDROID, rel), 'utf8');
const baseCleartext = (xml: string) => (xml.match(/<base-config cleartextTrafficPermitted="(true|false)"/) || [])[1];
const domainConfig = (xml: string) => (xml.match(/<domain-config cleartextTrafficPermitted="false">[\s\S]*?<\/domain-config>/) || [''])[0];

describe('P0-24 — cleartext só em debug', () => {
  const main = ler('main/res/xml/network_security_config.xml');

  it('release (src/main) bloqueia HTTP em texto puro', () => {
    expect(baseCleartext(main)).toBe('false');
  });

  it.each(['debug', 'debugOptimized'])('variante %s libera HTTP local e mantém o mesmo domain-config/pin-set do main', (v) => {
    const xml = ler(`${v}/res/xml/network_security_config.xml`);
    expect(baseCleartext(xml)).toBe('true');
    expect(domainConfig(xml).replace(/\s+/g, ' ')).toBe(domainConfig(main).replace(/\s+/g, ' '));
  });

  it('o domínio de produção nunca aceita cleartext', () => {
    expect(domainConfig(main)).toContain('api.techdriver.com.br');
  });
});

describe('T-07 — backup do Android', () => {
  it('allowBackup desligado no manifest principal', () => {
    const manifest = ler('main/AndroidManifest.xml');
    expect(manifest).toContain('android:allowBackup="false"');
    expect(manifest).not.toContain('android:allowBackup="true"');
  });
});
