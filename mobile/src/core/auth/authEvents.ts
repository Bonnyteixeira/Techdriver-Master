// Ponte entre o interceptor axios (módulo puro, sem acesso a Context) e o
// AuthContext (React) — achado real: quando o refresh automático de token
// falha (refresh token expirado/inválido), o interceptor já limpava o
// SecureStore, mas o AuthContext.user continuava setado em memória
// (isAuthenticated = !!user nunca reagia a isso), então o app ficava preso
// numa tela autenticada "fantasma" — toda chamada seguinte 401 pra sempre,
// sem nenhum aviso, sem redirecionar pro login. AuthProvider se registra
// aqui uma vez; o interceptor só dispara.
type Listener = () => void;

let listener: Listener | null = null;

export function registerForceLogout(cb: Listener): () => void {
  listener = cb;
  return () => {
    if (listener === cb) listener = null;
  };
}

export function emitForceLogout(): void {
  listener?.();
}
