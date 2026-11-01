import { readFileSync } from 'fs';
import { join } from 'path';
import { globSync } from 'glob';
import * as ts from 'typescript';

/**
 * RBAC Closure Audit — item 6 §10: cobertura automatizada de RBAC.
 *
 * Varre TODOS os controllers via AST e classifica CADA rota HTTP:
 *   - `PUBLIC`          — @Public() (sem autenticação, intencional)
 *   - `AUTH_ONLY`       — só JwtAuthGuard, sem RolesGuard (self-service / leitura interna)
 *   - `ALLOW_ANY`       — sob RolesGuard + @AllowAnyAuthenticated() (decisão explícita)
 *   - `ROLES`           — sob RolesGuard + @Roles(...) (classe ou método)
 *   - `GAP`             — sob RolesGuard SEM @Roles e SEM @AllowAnyAuthenticated  ← vulnerabilidade
 *
 * Meta: 0 GAPs. Cobertura = (ROLES + ALLOW_ANY) / (rotas sob RolesGuard).
 */

const SRC = join(__dirname, '..', '..');
const HTTP_DECORATORS = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete', 'All', 'Head', 'Options']);

type Verdict = 'PUBLIC' | 'AUTH_ONLY' | 'ALLOW_ANY' | 'ROLES' | 'GAP';

interface RouteInfo {
  file: string;
  controller: string;
  handler: string;
  httpMethod: string;
  verdict: Verdict;
}

function decoratorName(d: ts.Decorator): string {
  const expr = d.expression;
  if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression)) return expr.expression.text;
  if (ts.isIdentifier(expr)) return expr.text;
  return '';
}

function useGuardsHasRolesGuard(decorators: readonly ts.Decorator[]): boolean {
  for (const d of decorators) {
    if (decoratorName(d) !== 'UseGuards') continue;
    const expr = d.expression as ts.CallExpression;
    const argsText = expr.arguments.map((a) => a.getText()).join(',');
    if (/\bRolesGuard\b/.test(argsText)) return true;
  }
  return false;
}

function hasDecorator(decorators: readonly ts.Decorator[], name: string): boolean {
  return decorators.some((d) => decoratorName(d) === name);
}

function collectRoutes(): RouteInfo[] {
  const files = globSync('**/*.controller.ts', { cwd: SRC, absolute: true }).sort();
  const routes: RouteInfo[] = [];

  for (const file of files) {
    const rel = file.slice(SRC.length + 1).replace(/\\/g, '/');
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);

    source.forEachChild((node) => {
      if (!ts.isClassDeclaration(node) || !node.name) return;
      const classDecos = ts.getDecorators(node) ?? [];
      const isController = hasDecorator(classDecos, 'Controller');
      if (!isController) return;

      const controller = node.name.text;
      const classUnderRolesGuard = useGuardsHasRolesGuard(classDecos);
      const classHasRoles = hasDecorator(classDecos, 'Roles');
      const classAllowAny = hasDecorator(classDecos, 'AllowAnyAuthenticated');
      const classPublic = hasDecorator(classDecos, 'Public');

      for (const member of node.members) {
        if (!ts.isMethodDeclaration(member) || !member.name) continue;
        const decos = ts.getDecorators(member) ?? [];
        const httpDeco = decos.map(decoratorName).find((n) => HTTP_DECORATORS.has(n));
        if (!httpDeco) continue;

        const handler = member.name.getText();
        const methodUnderRolesGuard = useGuardsHasRolesGuard(decos);
        const underRolesGuard = classUnderRolesGuard || methodUnderRolesGuard;
        const hasRoles = classHasRoles || hasDecorator(decos, 'Roles');
        const allowAny = classAllowAny || hasDecorator(decos, 'AllowAnyAuthenticated');
        const isPublic = classPublic || hasDecorator(decos, 'Public');

        let verdict: Verdict;
        if (isPublic) verdict = 'PUBLIC';
        else if (!underRolesGuard) verdict = 'AUTH_ONLY';
        else if (hasRoles) verdict = 'ROLES';
        else if (allowAny) verdict = 'ALLOW_ANY';
        else verdict = 'GAP';

        routes.push({ file: rel, controller, handler, httpMethod: httpDeco, verdict });
      }
    });
  }
  return routes;
}

describe('RBAC coverage — item 6 §10 (Closure Audit)', () => {
  const routes = collectRoutes();

  it('varreu um número plausível de controllers/rotas', () => {
    const controllers = new Set(routes.map((r) => r.controller));
    expect(controllers.size).toBeGreaterThanOrEqual(80);
    expect(routes.length).toBeGreaterThanOrEqual(600);
  });

  it('cobertura RBAC (rotas sob RolesGuard com @Roles ou @AllowAnyAuthenticated) ≥ 95%', () => {
    const sobGuard = routes.filter((r) => r.verdict === 'ROLES' || r.verdict === 'ALLOW_ANY' || r.verdict === 'GAP');
    const cobertas = sobGuard.filter((r) => r.verdict !== 'GAP');
    const pct = (cobertas.length / sobGuard.length) * 100;

    console.log(
      `[RBAC coverage] rotas totais=${routes.length} | sob RolesGuard=${sobGuard.length} | ` +
        `cobertas=${cobertas.length} | cobertura=${pct.toFixed(2)}% | ` +
        `PUBLIC=${routes.filter((r) => r.verdict === 'PUBLIC').length} | ` +
        `AUTH_ONLY=${routes.filter((r) => r.verdict === 'AUTH_ONLY').length} | ` +
        `ALLOW_ANY=${routes.filter((r) => r.verdict === 'ALLOW_ANY').length}`,
    );

    expect(pct).toBeGreaterThanOrEqual(95);
  });

  it('ZERO rotas GAP (sob RolesGuard sem @Roles e sem @AllowAnyAuthenticated)', () => {
    const gaps = routes.filter((r) => r.verdict === 'GAP');
    if (gaps.length) {
      console.error(
        'GAPS de RBAC encontrados:\n' +
          gaps.map((g) => `  - ${g.file} :: ${g.controller}.${g.handler} (@${g.httpMethod})`).join('\n'),
      );
    }
    expect(gaps.map((g) => `${g.controller}.${g.handler}`)).toEqual([]);
  });

  it('rotas AUTH_ONLY (só JwtAuthGuard, sem RolesGuard) são um conjunto conhecido e revisado', () => {
    // Estas rotas NÃO passam por RolesGuard — a autorização fina é feita no
    // service (dono do recurso, membro da conversa, self-service) ou são
    // públicas de propósito. Snapshot travado: qualquer NOVO controller sem
    // RolesGuard falha aqui e força revisão manual (item 4 §10).
    const REVISADOS = [
      'AuthController',                 // login/refresh/logout/register — self
      'BrandingController',             // GET /branding público por slug + GET próprio (tenant do JWT)
      'DriverRegistrationController',   // onboarding pré-vínculo
      'HealthController',               // liveness/readiness
      'LegalTermsPublicController',     // RN-040: texto vigente dos termos antes do cadastro (só leitura)
      'MfaController',                  // setup/verify do próprio MFA
      'PassengerRegistrationController',// onboarding pré-vínculo
      'PhoneVerificationController',    // RN-038: OTP do cadastro (pré-vínculo; limites por IP, telefone e código)
      'PublicLocationsController',      // catálogo público de operações ativas
      'SiteContentPublicController',    // site institucional: só conteúdo PUBLICADO + imagens + envio de formulário (5/min por IP)
    ].sort();
    const authOnlyControllers = [...new Set(routes.filter((r) => r.verdict === 'AUTH_ONLY').map((r) => r.controller))].sort();
    console.log(`[RBAC coverage] controllers AUTH_ONLY: ${authOnlyControllers.join(', ') || '(nenhum)'}`);
    expect(authOnlyControllers).toEqual(REVISADOS);
  });
});
