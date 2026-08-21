#!/usr/bin/env node
/**
 * Audita referências de recursos Android (@drawable, @mipmap, @color, @string)
 * em res/ e no AndroidManifest, apontando as que não têm definição local.
 *
 * Existe porque o EAS Build só reporta "Gradle build failed with unknown
 * error": uma referência quebrada (ex.: `@drawable/splashscreen_logo` cujo PNG
 * foi apagado) só aparece 12 minutos depois, como
 * "Android resource linking failed" na task :app:processReleaseResources.
 * Rodar isto antes do build troca esses 12 minutos por 1 segundo.
 *
 * Uso: node scripts/check-android-resources.js   (sai com código 1 se quebrado)
 */
const fs = require('fs');
const path = require('path');

const RES = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
const MANIFEST = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

const files = walk(RES);
if (fs.existsSync(MANIFEST)) files.push(MANIFEST);

const defs = { drawable: new Set(), mipmap: new Set(), color: new Set(), string: new Set() };

for (const file of files) {
  const rel = path.relative(RES, file).split(path.sep).join('/');
  const bucket = rel.split('/')[0] || '';
  const base = path.basename(file).replace(/\.(png|webp|jpg|jpeg|xml)$/i, '');

  if (bucket.startsWith('drawable')) defs.drawable.add(base);
  if (bucket.startsWith('mipmap')) defs.mipmap.add(base);

  if (bucket.startsWith('values') && file.endsWith('.xml')) {
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/<(color|string)\s+name="([^"]+)"/g)) {
      defs[m[1]].add(m[2]);
    }
  }
}

// Recursos que vêm de bibliotecas (AppCompat/Material), não do projeto.
// `abc_` é o prefixo do AppCompat — confirmado no build real, que acusou
// apenas splashscreen_logo e linkou os `abc_*` normalmente.
const FROM_LIBRARIES = /^(abc_|material_|mtrl_|design_|notification_(?!icon_color)|exo_)/;

const missing = new Set();
for (const file of files) {
  if (!file.endsWith('.xml')) continue;
  const text = fs.readFileSync(file, 'utf8');
  // @style/ fica de fora: temas como Theme.SplashScreen vêm de bibliotecas.
  for (const m of text.matchAll(/[@?](drawable|mipmap|color|string)\/([A-Za-z0-9_.]+)/g)) {
    const [full, type, name] = m;
    if (FROM_LIBRARIES.test(name)) continue;
    if (!defs[type].has(name)) {
      missing.add(`${path.relative(path.join(__dirname, '..'), file).split(path.sep).join('/')} -> ${full}`);
    }
  }
}

if (missing.size > 0) {
  console.error('REFERENCIAS QUEBRADAS (o build Gradle vai falhar em :app:processReleaseResources):');
  for (const m of missing) console.error('  ' + m);
  process.exit(1);
}
console.log('OK: nenhuma referencia local de recurso quebrada.');
