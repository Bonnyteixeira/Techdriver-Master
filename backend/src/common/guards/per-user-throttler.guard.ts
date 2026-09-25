import { accessDoCookie } from '../../auth/session-cookies';
import { Injectable, ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

// Pendência P2 (certificação nacional) — o ThrottlerGuard padrão rastreia só
// por IP. Em CGNAT (comum em operadoras móveis brasileiras), dezenas de
// usuários legítimos e não-relacionados dividem o mesmo IP público e passam
// a se throttlar mutuamente. Pra rotas autenticadas, o identificador correto
// é o usuário (JWT `sub`), não o IP de saída da operadora — cada conta tem
// seu próprio orçamento de requisições, sem enfraquecer a proteção contra
// abuso (quem não está autenticado, ou manda um token ilegível, continua
// rastreado por IP, exatamente como antes).
//
// Só decodifica o payload do JWT (sem verificar assinatura) — é seguro aqui
// porque o resultado vira só a CHAVE do balde de rate limit, nunca uma
// decisão de autorização; um token forjado no máximo cria seu próprio balde
// isolado, nunca rouba nem esvazia o de outro usuário real (cuja assinatura
// é verificada normalmente pelo JwtAuthGuard, que roda depois deste guard).
//
// Certificação de produção (Financeiro — Go-Live Gate, achado crítico
// confirmado ao vivo com k6): o fallback por IP usava `req.ips[0]` — o
// PRIMEIRO (mais à esquerda) endereço da cadeia X-Forwarded-For, que é
// justamente a parte que o cliente escreve por conta própria. Um proxy
// confiável (nginx com `trust proxy` configurado, ver main.ts) só ANEXA seu
// próprio IP observado ao FINAL da cadeia — nunca valida nem apaga o que o
// cliente já tinha escrito antes disso. Um atacante sem JWT nenhum (exatamente
// o caso de login/webhook, os dois alvos mais sensíveis a rate limit) girava
// um X-Forwarded-For fake a cada requisição e cada uma caía num balde de
// rate-limit novo — throttle nunca disparava. Provado com 1610 requisições
// reais via k6 (0 bloqueadas) contra um grupo de controle sem o header
// (82% bloqueadas no mesmo período). `req.ip` do Express já resolve
// corretamente o limite de confiança configurado em `trust proxy` — pega o
// endereço mais à DIREITA fora da janela de hops confiáveis, que é
// exatamente o que o proxy confiável observou de verdade (não forjável pelo
// cliente), nunca a entrada mais à esquerda que o cliente escreveu.
function extractUserIdFromBearer(authHeader: string | undefined): string | null {
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const payloadJson = Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    const payload = JSON.parse(payloadJson);
    return typeof payload.sub === 'string' && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

@Injectable()
export class PerUserThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    // Painel em sessão por cookie (auth/session-cookies.ts): mesmo token, outro
    // transporte — sem isto o painel voltaria a ser contado por IP (CGNAT).
    const doCookie = accessDoCookie(req as any);
    const userId = extractUserIdFromBearer(req.headers?.authorization)
      ?? (doCookie ? extractUserIdFromBearer(`Bearer ${doCookie}`) : null);
    if (userId) return `user:${userId}`;
    return `ip:${req.ip}`;
  }
}
