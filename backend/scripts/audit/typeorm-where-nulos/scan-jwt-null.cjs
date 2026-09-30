// 2ª passada: o tenantId do JWT é null para papéis Matriz (jwt.strategy.ts), mas
// muitos controllers declaram `@CurrentUser('tenantId') x: string`. Reescreve em
// memória para `string | null`, liga strictNullChecks e lista onde um tenantId
// possivelmente nulo é repassado a um parâmetro/propriedade que não aceita nulo.
const ts = require(require('path').resolve(__dirname, '../../../node_modules/typescript'));
const path = require('path');
const root = path.resolve(__dirname, '../../..');
const cfg = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile).config;
cfg.compilerOptions.strictNullChecks = true;
cfg.compilerOptions.incremental = false;
const parsed = ts.parseJsonConfigFileContent(cfg, ts.sys, root);
const files = parsed.fileNames.filter((f) => f.includes('/src/') && !f.endsWith('.spec.ts') && !f.includes('/migrations/'));
const host = ts.createCompilerHost(parsed.options);
const orig = host.getSourceFile;
host.getSourceFile = (fn, lv, ...r) => {
  if (fn.includes('/backend/src/') && fn.endsWith('.controller.ts')) {
    let txt = ts.sys.readFile(fn);
    txt = txt.replace(/(@CurrentUser\(\s*'tenantId'\s*\)\s+\w+\??\s*:\s*)string(?!\s*\|)/g, '$1string | null');
    return ts.createSourceFile(fn, txt, lv, true);
  }
  return orig(fn, lv, ...r);
};
const program = ts.createProgram(files, parsed.options, host);
const diags = ts.getPreEmitDiagnostics(program).filter((d) => d.file && files.includes(d.file.fileName));
const out = [];
for (const d of diags) {
  const msg = ts.flattenDiagnosticMessageText(d.messageText, ' ');
  if (!/null/.test(msg)) continue;
  const txt = d.file.text.slice(d.start, d.start + d.length);
  if (!/tenant/i.test(txt)) continue;
  const { line } = d.file.getLineAndCharacterOfPosition(d.start);
  out.push(`${path.relative(root, d.file.fileName)}:${line + 1}  [${txt.replace(/\s+/g, ' ').slice(0, 60)}]  ${msg.slice(0, 110)}`);
}
console.log([...new Set(out)].join('\n'));
console.error('total', out.length);
