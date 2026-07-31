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

export async function assertPublicUrl(rawUrl: string): Promise<void> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('URL inválida.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Apenas URLs http/https são permitidas.');
  }
  const hostname = parsed.hostname;
  if (hostname === 'localhost') throw new Error('Endereço não permitido (rede interna).');

  let addresses: string[];
  if (isIPv4(hostname) || isIPv6(hostname)) {
    addresses = [hostname];
  } else {
    try {
      const results = await lookup(hostname, { all: true });
      addresses = results.map((r) => r.address);
    } catch {
      throw new Error('Não foi possível resolver o endereço informado.');
    }
  }
  if (addresses.length === 0 || addresses.some(isBlockedIp)) {
    throw new Error('Endereço não permitido (rede interna/reservada).');
  }
}
