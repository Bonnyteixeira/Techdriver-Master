import { lookup } from 'dns/promises';
import { isIPv4, isIPv6 } from 'net';

// Achado real (pentest — certificação nacional): IntegrationsService.testWhatsApp/
// createWhatsAppQr/getWhatsAppStatus fazem fetch server-side pra uma URL que o
// próprio usuário informa (`urlBase` — instância self-hosted de Evolution API/Z-API).
// Sem validação nenhuma, isso é SSRF clássico: testado ao vivo apontando
// `urlBase` pro hostname interno de outro container Docker
// (http://techdriver_backend:3001/api/v1/health) e o backend confirmou HTTP 200
// — ou seja, um MASTER_ADMIN/SUPER_ADMIN (únicos papéis com acesso a este
// endpoint) consegue usar o próprio backend como proxy pra sondar a rede interna
// (Postgres, Redis, outros containers, e em produção real na nuvem — o endpoint
// de metadata 169.254.169.254, usado pra roubo de credenciais de IAM).
// Resolve o hostname e barra IPs privados/reservados/loopback/link-local antes
// do fetch acontecer — não impede reconfigurar o app pra usar HTTP, mas impede
// o servidor de virar proxy pra rede interna.
function isBlockedIp(ip: string): boolean {
  if (isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 — loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 — link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 0) return true; // 0.0.0.0/8
    return false;
  }
  if (isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1') return true; // loopback
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true; // link-local / unique-local
    if (lower.startsWith('::ffff:')) return isBlockedIp(lower.slice(7)); // IPv4-mapped
    return false;
  }
  return true; // não reconhecido como IP válido — mais seguro recusar
}

// Fechamento pra produção (2026-09-22) — achado real (TOCTOU/DNS rebinding):
// esta função só validava o hostname e deixava o `fetch` seguinte resolver
// DNS de novo. Um domínio malicioso com TTL baixo (controlado pelo próprio
// atacante, já que quem chama isto é sempre MASTER_ADMIN/SUPER_ADMIN
// configurando uma integração) pode responder IP público na validação e IP
// interno/reservado no fetch real, milissegundos depois — janela clássica
// de DNS rebinding. Agora retorna o(s) IP(s) já validados; o chamador deve
// fixar a conexão real neles (ver PinnedFetchOptions/fetchPinned), nunca
// deixar o cliente HTTP resolver o hostname de novo.
// Erro do guard com mensagem própria pra mostrar ao usuário (antes caía no
// catch genérico do chamador como "não foi possível contatar o servidor" —
// quem informava um servidor na rede local achava que estava fora do ar).
export class SsrfBlockedError extends Error {}

export interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

// SSRF_ALLOWED_INTERNAL_HOSTS="evolution,outro" — lido a cada chamada (barato,
// e o teste consegue trocar o env). IP literal e localhost nunca entram.
export function hostInternoPermitido(hostname: string): boolean {
  const h = hostname.trim().toLowerCase();
  if (!h || h === 'localhost' || isIPv4(h) || isIPv6(h)) return false;
  return (process.env.SSRF_ALLOWED_INTERNAL_HOSTS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .includes(h);
}

export async function assertPublicUrl(rawUrl: string): Promise<ResolvedAddress[]> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SsrfBlockedError('URL inválida.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SsrfBlockedError('Apenas URLs http/https são permitidas.');
  }
  // WHATWG URL devolve IPv6 literal COM colchetes (`[2001:db8::1]`) — sem
  // tirá-los, isIPv6() dava false e o valor ia para dns.lookup(), que no Linux
  // (produção/CI) falha com ENOTFOUND: todo IPv6 literal era recusado como
  // "não resolvível", e os IPv6 internos (::1, fd00::/8) só eram barrados por
  // acidente, sem passar pela checagem de rede interna.
  const hostname = parsed.hostname.startsWith('[') && parsed.hostname.endsWith(']')
    ? parsed.hostname.slice(1, -1)
    : parsed.hostname;
  if (hostname === 'localhost') throw new SsrfBlockedError('Endereço não permitido (rede interna).');

  // Exceção EXPLÍCITA da infraestrutura (nunca do painel): serviços internos
  // do próprio compose que o backend precisa alcançar — hoje só a Evolution
  // API (WhatsApp self-hosted, host "evolution" na rede Docker). Só nomes de
  // host exatos (nunca IP/faixa); a conexão continua presa aos IPs resolvidos
  // aqui (pinnedDispatcher), sem nova resolução de DNS no fetch.
  if (hostInternoPermitido(hostname)) {
    try {
      const results = await lookup(hostname, { all: true });
      if (results.length > 0) return results.map((r) => ({ address: r.address, family: r.family as 4 | 6 }));
    } catch {
      // cai no erro abaixo
    }
    throw new SsrfBlockedError('Não foi possível resolver o endereço informado.');
  }

  let addresses: ResolvedAddress[];
  if (isIPv4(hostname)) {
    addresses = [{ address: hostname, family: 4 }];
  } else if (isIPv6(hostname)) {
    addresses = [{ address: hostname, family: 6 }];
  } else {
    try {
      const results = await lookup(hostname, { all: true });
      addresses = results.map((r) => ({ address: r.address, family: r.family as 4 | 6 }));
    } catch {
      throw new SsrfBlockedError('Não foi possível resolver o endereço informado.');
    }
  }
  if (addresses.length === 0 || addresses.some((a) => isBlockedIp(a.address))) {
    throw new SsrfBlockedError('Endereço não permitido (rede interna/reservada).');
  }
  return addresses;
}
