// Extraído de motoristas.service.ts (único consumidor original) — reaproveitado
// agora por passageiros.service.ts (foto de perfil do passageiro, mesmo
// formato data-URI-base64-na-coluna). Puro, sem dependências externas.

export function stripDataUriPrefix(value: string): string {
  const match = value.match(/^data:[^;]+;base64,(.*)$/s);
  return match ? match[1] : value;
}

export function detectImageMime(buffer: Buffer): string {
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
  return 'image/jpeg';
}
