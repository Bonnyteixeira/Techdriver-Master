// Varre backend/src: toda propriedade dentro de um objeto `where:` (find/findOne/count/update...)
// cujo valor PODE ser undefined/null (checker com strictNullChecks ligado só para a análise).
// TypeORM 1.x lança erro nesses casos → 500 em tempo de execução.
const ts = require(require('path').resolve(__dirname, '../../../node_modules/typescript'));
const path = require('path');
const root = path.resolve(__dirname, '../../..');
const cfg = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile).config;
cfg.compilerOptions.strictNullChecks = true;
cfg.compilerOptions.incremental = false;
const parsed = ts.parseJsonConfigFileContent(cfg, ts.sys, root);
const files = parsed.fileNames.filter((f) => f.includes('/src/') && !f.endsWith('.spec.ts') && !f.includes('/migrations/'));
const program = ts.createProgram(files, parsed.options);
const checker = program.getTypeChecker();
const out = [];
const podeSerVazio = (t) => {
  if (t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.Void)) return true;
  if (t.isUnion()) return t.types.some(podeSerVazio);
  return false;
};
for (const sf of program.getSourceFiles()) {
  if (!files.includes(sf.fileName)) continue;
  const visit = (n) => {
    if (ts.isPropertyAssignment(n) && n.name.getText(sf) === 'where') {
      const objs = [];
      const col = (e) => {
        if (ts.isObjectLiteralExpression(e)) objs.push(e);
        else if (ts.isArrayLiteralExpression(e)) e.elements.forEach(col);
      };
      col(n.initializer);
      for (const o of objs) for (const p of o.properties) {
        let expr = null;
        if (ts.isShorthandPropertyAssignment(p)) expr = p.name;
        else if (ts.isPropertyAssignment(p)) expr = p.initializer;
        if (!expr || ts.isObjectLiteralExpression(expr)) continue;
        const t = checker.getTypeAtLocation(expr);
        if (podeSerVazio(t)) {
          const { line } = sf.getLineAndCharacterOfPosition(p.getStart(sf));
          out.push(`${path.relative(root, sf.fileName)}:${line + 1}  ${p.getText(sf).replace(/\s+/g, ' ').slice(0, 90)}  :: ${checker.typeToString(t)}`);
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
console.log(out.join('\n'));
console.error(`total: ${out.length}`);
