// Endereço do login do Painel (botão "Área do Cliente").
// Em produção/Docker, definir VITE_PAINEL_URL no build do site.
// `?entrada=site` faz o painel sempre pedir autenticação (encerra sessão
// anterior em vez de pular direto para o dashboard).
const base: string = import.meta.env.VITE_PAINEL_URL || 'http://localhost:5173/login';
export const PAINEL_LOGIN_URL = `${base}${base.includes('?') ? '&' : '?'}entrada=site`;
