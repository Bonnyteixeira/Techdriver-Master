// P7/P9 (hardening) — mesma allowlist usada no CORS HTTP (main.ts), agora
// também nos gateways WebSocket. Achado da auditoria: os dois gateways
// (messaging, events) usavam `cors: { origin: '*', credentials: true }` —
// combinação que doc/SECURITY.md §22 proíbe explicitamente (CORS aberto com
// credenciais é uma combinação insegura, não duas exigências independentes).
export function getAllowedOrigins(): string[] {
  const origins = new Set([
    process.env.FRONTEND_URL || 'http://localhost:5173',
    process.env.WEBSITE_URL || 'http://localhost:3000',
  ]);
  if (process.env.NODE_ENV !== 'production') {
    origins.add('http://localhost:3000');
    origins.add('http://localhost:5173');
  }
  return [...origins];
}
