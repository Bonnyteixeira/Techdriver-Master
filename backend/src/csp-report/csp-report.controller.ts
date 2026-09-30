import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { Body, Controller, HttpCode, HttpStatus, Logger, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { MetricsService } from '../observability/metrics.service';

// ─────────────────────────────────────────────────────────────────────────────
//  Recebe relatórios de violação de Content-Security-Policy (2026-09-25).
//
//  O Caddy envia CSP para o painel (docker/Caddyfile). Os navegadores postam
//  aqui cada violação, nos dois formatos existentes:
//    • report-uri  → Content-Type application/csp-report  { "csp-report": {...} }
//    • report-to   → Content-Type application/reports+json [ { type, body } ]
//  Cada relatório vira 1 linha de log estruturado (Loki/Grafana) e incrementa
//  csp_violations_total{diretiva,modo}. Nada é persistido no banco.
//
//  Público de propósito (o navegador não manda credencial nesse POST);
//  limitado por IP e por tamanho (32 KB, parser próprio em main.ts), e os
//  campos são truncados e reduzidos a origem+caminho — um relatório nunca
//  grava query string (que poderia carregar token ou dado pessoal).
// ─────────────────────────────────────────────────────────────────────────────
interface RelatorioCsp {
  diretiva: string;
  bloqueado: string;
  pagina: string;
  arquivo: string;
  linha?: number;
  modo: 'report' | 'enforce';
}

const corta = (v: unknown, max = 200) => String(v ?? '').slice(0, max);

function semQuery(url: unknown): string {
  const s = corta(url, 500);
  if (!/^https?:/i.test(s)) return corta(s, 80); // 'inline', 'eval', 'data', 'self'...
  try {
    const u = new URL(s);
    return `${u.origin}${u.pathname}`.slice(0, 200);
  } catch {
    return 'url-invalida';
  }
}

// A diretiva vira RÓTULO de métrica numa rota pública: sem allowlist, qualquer
// um criava séries novas à vontade (60 req/min × 20 relatórios por IP) — memória
// sem teto no processo e no Prometheus. Só nomes de diretiva CSP reais passam.
const DIRETIVAS_CSP = new Set([
  'default-src', 'script-src', 'script-src-elem', 'script-src-attr', 'style-src', 'style-src-elem', 'style-src-attr',
  'img-src', 'font-src', 'connect-src', 'media-src', 'object-src', 'frame-src', 'child-src', 'worker-src',
  'manifest-src', 'prefetch-src', 'base-uri', 'form-action', 'frame-ancestors', 'navigate-to', 'sandbox',
  'upgrade-insecure-requests', 'require-trusted-types-for', 'trusted-types', 'fenced-frame-src', 'report-to', 'report-uri',
]);
const diretivaConhecida = (v: string): string => (DIRETIVAS_CSP.has(v) ? v : 'outra');

export function normalizarRelatoriosCsp(corpo: unknown): RelatorioCsp[] {
  const itens: Array<Record<string, unknown>> = [];
  if (Array.isArray(corpo)) {
    for (const r of corpo.slice(0, 20)) {
      if (r && typeof r === 'object' && (r as any).type === 'csp-violation' && (r as any).body) itens.push((r as any).body);
    }
  } else if (corpo && typeof corpo === 'object' && (corpo as any)['csp-report']) {
    itens.push((corpo as any)['csp-report']);
  }
  return itens.map((b) => ({
    diretiva: diretivaConhecida(corta(b['effectiveDirective'] ?? b['effective-directive'] ?? b['violated-directive'] ?? '', 60).split(' ')[0].toLowerCase()),
    bloqueado: semQuery(b['blockedURL'] ?? b['blocked-uri']),
    pagina: semQuery(b['documentURL'] ?? b['document-uri']),
    arquivo: semQuery(b['sourceFile'] ?? b['source-file']),
    linha: Number(b['lineNumber'] ?? b['line-number']) || undefined,
    modo: String(b['disposition'] ?? '').toLowerCase() === 'enforce' ? 'enforce' : 'report',
  }));
}

@ApiExcludeController()
@Controller('security/csp-report')
@ContextoRlsDaRota('rede', 'relatório CSP anônimo do navegador')
export class CspReportController {
  private readonly logger = new Logger('CSP');

  constructor(private readonly metrics: MetricsService) {}

  @Post()
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  receber(@Body() corpo: unknown, @Req() req: Request): void {
    for (const r of normalizarRelatoriosCsp(corpo)) {
      this.metrics.incCspViolation(r.diretiva, r.modo);
      this.logger.warn(JSON.stringify({ evento: 'csp_violation', ...r, ua: corta(req.headers['user-agent'], 120) }));
    }
  }
}
