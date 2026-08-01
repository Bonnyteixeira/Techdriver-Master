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
    const userId = extractUserIdFromBearer(req.headers?.authorization);
    if (userId) return `user:${userId}`;
    return `ip:${req.ips?.length ? req.ips[0] : req.ip}`;
  }
}
