import React from 'react';
import { captureException } from '../lib/sentry';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
}

// Fase 2 (observabilidade) — sem isso, uma exceção de renderização React
// derrubava a árvore inteira numa tela branca sem nenhum registro em lugar
// nenhum (nem console, nem Sentry). Mesmo raciocínio do HttpExceptionFilter
// no backend: capturar o que antes passava despercebido.
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    captureException(error);
    // eslint-disable-next-line no-console
    console.error('[ErrorBoundary] Erro de renderização não tratado:', error, info.componentStack);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', gap: 12, fontFamily: 'sans-serif' }}>
          <h1>Ocorreu um erro inesperado</h1>
          <p>A equipe técnica já foi notificada. Tente recarregar a página.</p>
          <button onClick={() => window.location.reload()} style={{ padding: '8px 16px', cursor: 'pointer' }}>
            Recarregar
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
