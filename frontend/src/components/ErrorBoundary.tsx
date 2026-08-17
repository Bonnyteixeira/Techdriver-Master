import React from 'react';
import { captureException } from '../lib/sentry';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
  componentStack?: string;
}

// Fase 2 (observabilidade) — sem isso, uma exceção de renderização React
// derrubava a árvore inteira numa tela branca sem nenhum registro em lugar
// nenhum (nem console, nem Sentry). Mesmo raciocínio do HttpExceptionFilter
// no backend: capturar o que antes passava despercebido.
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    captureException(error);
    this.setState({ componentStack: info.componentStack ?? undefined });
    // eslint-disable-next-line no-console
    console.error('[ErrorBoundary] Erro de renderização não tratado:', error, info.componentStack);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', gap: 12, fontFamily: 'sans-serif', padding: 24 }}>
          <h1>Ocorreu um erro inesperado</h1>
          <p>A equipe técnica já foi notificada. Tente recarregar a página.</p>
          <button onClick={() => window.location.reload()} style={{ padding: '8px 16px', cursor: 'pointer' }}>
            Recarregar
          </button>
          {import.meta.env.DEV && this.state.error && (
            <pre style={{ maxWidth: '90vw', maxHeight: '50vh', overflow: 'auto', background: '#1a1a1a', color: '#f87171', padding: 16, borderRadius: 8, fontSize: 12, textAlign: 'left' }}>
              {this.state.error.name}: {this.state.error.message}
              {'\n'}{this.state.error.stack}
              {this.state.componentStack ? `\n---component stack---${this.state.componentStack}` : ''}
            </pre>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}
